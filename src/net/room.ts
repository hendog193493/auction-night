// Online rooms. The host holds the only real state and sends each device its own redacted view.
import type {
  Command, Content, DraftSettings, GameStore, PlayerInfo, RoomStatus, Seat, View,
} from '../contracts/types';
import { DEFAULT_SETTINGS } from '../contracts/types';
import { draftView, setFriendResult, timeoutAction } from '../engine/draft';
import { closeVote, imposterView } from '../engine/imposter';
import { runCommand, type Core, type Game } from '../engine/session';
import { tallyVotes } from '../judge/friend';
import type { Conn, Transport } from './transport';

type ToHost = { t: 'hello'; name: string; token: string } | { t: 'cmd'; cmd: Command };
type ToGuest = { t: 'view'; view: View; msLeft: number | null } | { t: 'bye'; reason: 'removed' };

export interface RoomStore extends GameStore {
  /** Resolves once the room is open (host) or the first view arrived (guest); rejects with a plain sentence. */
  ready: Promise<void>;
  leave(): void;
}

interface KeyValue { getItem(k: string): string | null; setItem(k: string, v: string): void }

const HOST_ID = 'host';
const NAME_MAX = 24;
const CODE_TRIES = 6;
const cleanName = (n: unknown) => (typeof n === 'string' ? n.trim().slice(0, NAME_MAX) : '') || 'Guest';
const newCode = () => String(Math.floor(Math.random() * 10000)).padStart(4, '0');

interface Player { id: string; name: string; token: string | null; connected: boolean; seat: Seat | null; conn: Conn | null; error: string | null }

export interface HostOptions {
  transport: Transport;
  content: Content;
  name: string;
  settings?: Partial<DraftSettings>;
  code?: string; // tests
  now?: () => number;
}

export function createHostStore(opts: HostOptions): RoomStore {
  const now = opts.now ?? Date.now;
  let code = opts.code ?? newCode();
  let status: RoomStatus = 'connecting';
  let core: Core = { settings: { ...DEFAULT_SETTINGS, ...opts.settings }, content: opts.content, game: null };
  const players: Player[] = [{ id: HOST_ID, name: cleanName(opts.name), token: null, connected: true, seat: 0, conn: null, error: null }];
  const kicked = new Set<string>();
  const votes = new Map<string, Seat>();
  let imposterIds: string[] = [];
  let nextId = 1;
  let deadline: number | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let timedState: unknown = null;
  const subs = new Set<(v: View) => void>();

  const host = players[0];
  const connected = () => players.filter((p) => p.connected);
  const voters = () => {
    const audience = connected().filter((p) => p.seat === null);
    return audience.length ? audience : connected().filter((p) => p.seat !== null);
  };

  function viewFor(p: Player): View {
    const g = core.game;
    const draft = g?.type === 'draft' ? draftView(g.state) : null;
    const friendVote = g?.type === 'draft' && g.state.phase.kind === 'showdown' && g.state.settings.judge === 'friend' && !g.state.result;
    const info: PlayerInfo[] = players.map(({ id, name, connected, seat }) => ({ id, name, connected, seat }));
    return {
      room: { code, isHost: p === host, status, players: info },
      me: p.id,
      mySeat: p.seat,
      settings: draft ? draft.settings : core.settings,
      game: !g ? null
        : draft ? { type: 'draft', draft }
          : { type: 'imposter', imposter: imposterView((g as Extract<Game, { type: 'imposter' }>).state, imposterIds.indexOf(p.id)) },
      vote: friendVote ? { canVote: voters().includes(p), mine: votes.get(p.id) ?? null } : null,
      deadline,
      error: p.error,
    };
  }

  function broadcast() {
    if (status === 'lobby' || status === 'playing') status = core.game ? 'playing' : 'lobby';
    schedule();
    for (const p of players) {
      if (p === host || !p.conn || !p.connected) continue;
      const msg: ToGuest = { t: 'view', view: viewFor(p), msLeft: deadline === null ? null : Math.max(0, deadline - now()) };
      p.conn.send(JSON.stringify(msg));
    }
    const v = viewFor(host);
    subs.forEach((fn) => fn(v));
  }

  function setCore(next: Core) {
    core = next;
  }

  /** Turn timer (timeout = pass) and vote timers. Restarts only when the game state changes. */
  function schedule() {
    const g = core.game;
    const state = g?.state ?? null;
    if (state === timedState) return;
    timedState = state;
    if (timer) clearTimeout(timer);
    timer = null;
    deadline = null;
    if (!g) return;
    let ms = 0;
    let fire: () => void;
    if (g.type === 'draft' && g.state.phase.kind !== 'showdown') {
      ms = g.state.settings.turnSeconds * 1000;
      fire = () => {
        const a = timeoutAction(g.state);
        if (a) apply({ type: 'act', action: a }, { host: true, seat: 'any', player: 'any' });
      };
    } else if (g.type === 'draft' && g.state.settings.judge === 'friend' && !g.state.result) {
      ms = g.state.settings.voteSeconds * 1000;
      fire = finishVote;
    } else if (g.type === 'imposter' && g.state.phase === 'vote') {
      ms = core.settings.voteSeconds * 1000;
      fire = () => {
        if (core.game?.type === 'imposter') setCore({ ...core, game: { type: 'imposter', state: closeVote(core.game.state) } });
        broadcast();
      };
    } else return;
    deadline = now() + ms;
    timer = setTimeout(() => fire(), ms);
  }

  function finishVote() {
    const g = core.game;
    if (g?.type !== 'draft') return;
    const r = setFriendResult(g.state, tallyVotes(votes.values()));
    if (r.ok) setCore({ ...core, game: { type: 'draft', state: r.state } });
    broadcast();
  }

  function apply(cmd: Command, from: Parameters<typeof runCommand>[2], who: Player = host) {
    who.error = null;
    if (cmd.type === 'kick') return kick(cmd.playerId, who);
    if (cmd.type === 'vote') return vote(cmd.seat, who);
    const seated = (s: Seat) => players.find((p) => p.seat === s)?.name ?? `Player ${s + 1}`;
    const ids = cmd.type === 'startImposter' ? connected().map((p) => p.id) : imposterIds;
    const r = runCommand(core, cmd, from, {
      names: [seated(0), seated(1)],
      players: ids.map((id) => players.find((p) => p.id === id)?.name ?? 'Gone'),
    });
    if (r.ok) {
      setCore(r.core);
      imposterIds = ids;
      if (['startDraft', 'startImposter', 'reset'].includes(cmd.type)) votes.clear();
    } else who.error = r.error;
    broadcast();
  }

  function vote(seat: unknown, who: Player) {
    const g = core.game;
    if (g?.type !== 'draft' || g.state.phase.kind !== 'showdown' || g.state.settings.judge !== 'friend' || g.state.result) who.error = 'There is nothing to vote on right now.';
    else if (seat !== 0 && seat !== 1) who.error = 'Vote for one of the two drafters.';
    else if (!voters().includes(who)) who.error = 'The audience votes this time. Sit tight.';
    else if (votes.has(who.id)) who.error = 'You already voted.';
    else {
      votes.set(who.id, seat);
      if (voters().every((p) => votes.has(p.id))) return finishVote();
    }
    broadcast();
  }

  function kick(id: string, who: Player) {
    const p = players.find((x) => x.id === id);
    if (who !== host) who.error = 'Only the host can do that.';
    else if (!p || p === host) who.error = 'Pick a guest to remove.';
    else {
      players.splice(players.indexOf(p), 1);
      if (p.token) kicked.add(p.token);
      p.conn?.send(JSON.stringify({ t: 'bye', reason: 'removed' } satisfies ToGuest));
      p.conn?.close();
      if (p.seat !== null) seatNext(p.seat);
    }
    broadcast();
  }

  function seatNext(seat: Seat) {
    const next = players.find((x) => x.seat === null && x.connected);
    if (next) next.seat = seat;
  }

  function onConn(conn: Conn) {
    let me: Player | null = null;
    conn.onData((raw) => {
      let msg: ToHost;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'hello' && !me) {
        const token = typeof msg.token === 'string' ? msg.token.slice(0, 64) : '';
        if (!token || kicked.has(token)) {
          conn.send(JSON.stringify({ t: 'bye', reason: 'removed' } satisfies ToGuest));
          conn.close();
          return;
        }
        me = players.find((p) => p.token === token) ?? null;
        if (me) {
          me.conn?.close();
          Object.assign(me, { conn, connected: true });
        } else {
          me = { id: `p${nextId++}`, name: cleanName(msg.name), token, connected: true, seat: null, conn, error: null };
          players.push(me);
          const free = ([0, 1] as Seat[]).find((s) => !players.some((p) => p.seat === s));
          if (free !== undefined) me.seat = free;
        }
        broadcast();
      } else if (msg.t === 'cmd' && me && msg.cmd && typeof msg.cmd === 'object') {
        const idx = imposterIds.indexOf(me.id);
        try {
          apply(msg.cmd, { host: false, seat: me.seat, player: idx }, me);
        } catch {
          // Malformed guest command: never let it break the host.
          me.error = "That didn't work. Update the page and try again.";
          broadcast();
        }
      }
    });
    conn.onClose(() => {
      if (me && me.conn === conn) {
        me.connected = false;
        me.conn = null;
        broadcast();
      }
    });
  }

  const ready = (async () => {
    for (let i = 0; i < CODE_TRIES; i++) {
      try {
        await opts.transport.host(code, onConn);
        status = 'lobby';
        broadcast();
        return;
      } catch (e) {
        if ((e as Error).message !== 'taken' || opts.code) break;
        code = newCode();
      }
    }
    status = 'error';
    host.error = "Couldn't open a room. Check your connection and try again.";
    broadcast();
    throw new Error(host.error);
  })();
  ready.catch(() => {});

  return {
    ready,
    getView: () => viewFor(host),
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    send: (cmd) => apply(cmd, { host: true, seat: host.seat, player: imposterIds.indexOf(HOST_ID) }),
    leave() {
      if (timer) clearTimeout(timer);
      opts.transport.destroy();
    },
  };
}

export interface GuestOptions {
  transport: Transport;
  code: string;
  name: string;
  storage?: KeyValue;
  now?: () => number;
}

const TOKEN_KEY = 'auction-night-token';

export function createGuestStore(opts: GuestOptions): RoomStore {
  const now = opts.now ?? Date.now;
  const storage = opts.storage ?? globalThis.localStorage;
  let token = storage.getItem(TOKEN_KEY);
  if (!token) {
    token = crypto.randomUUID();
    storage.setItem(TOKEN_KEY, token);
  }
  let view: View = {
    room: { code: opts.code, isHost: false, status: 'connecting', players: [] },
    me: null, mySeat: null, settings: { ...DEFAULT_SETTINGS }, game: null, vote: null, deadline: null, error: null,
  };
  let conn: Conn | null = null;
  let removed = false;
  const subs = new Set<(v: View) => void>();
  const set = (v: View) => {
    view = v;
    subs.forEach((fn) => fn(view));
  };
  const status = (s: RoomStatus, error: string) => set({ ...view, room: { ...view.room!, status: s }, deadline: null, error });

  let gotFirst: () => void = () => {};
  let failFirst: (e: Error) => void = () => {};
  const first = new Promise<void>((res, rej) => {
    gotFirst = res;
    failFirst = rej;
  });
  const ready = (async () => {
    try {
      conn = await opts.transport.join(opts.code);
    } catch {
      const msg = 'No room with that code. Check the code and try again.';
      status('error', msg);
      throw new Error(msg);
    }
    conn.onData((raw) => {
      let msg: ToGuest;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (msg.t === 'bye') {
        removed = true;
        status('removed', 'The host removed you from this room.');
        failFirst(new Error(view.error!));
      } else if (msg.t === 'view') {
        set({ ...msg.view, deadline: msg.msLeft === null ? null : now() + msg.msLeft });
        gotFirst();
      }
    });
    conn.onClose(() => {
      if (!removed) status('host-left', 'The host left the room. Ask them to start a new one, then join with the new code.');
      failFirst(new Error(view.error ?? 'Disconnected.'));
    });
    conn.send(JSON.stringify({ t: 'hello', name: opts.name, token } satisfies ToHost));
    await first;
  })();
  ready.catch(() => {});

  return {
    ready,
    getView: () => view,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    send(cmd) {
      if (conn) conn.send(JSON.stringify({ t: 'cmd', cmd } satisfies ToHost));
      else set({ ...view, error: 'Still connecting. Try again in a moment.' });
    },
    leave() {
      removed = true;
      conn?.close();
      opts.transport.destroy();
    },
  };
}
