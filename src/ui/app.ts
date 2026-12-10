import QRCode from 'qrcode';
import type { Command, DraftAction, DraftSettings, Seat, View } from '../contracts';
import { fromHash, loadCustom, parseItems, saveCustom, shareLink, validate } from './custom';
import type { Html } from './html';
import { html } from './html';
import { categories, scenarios } from './content';
import { draftScreen, eventKey, eventText } from './screens/draft';
import { imposterScreen, imposterSetup, MAX_PLAYERS } from './screens/imposter';
import { customScreen, homeScreen, howtoScreen } from './screens/pages';
import { guestLobby, hostLobby, hostScreen, joinScreen, statusScreen, validateJoin } from './screens/room';
import { LIMITS, setupScreen } from './screens/setup';
import { showdownScreen } from './screens/showdown';
import { initialUi, type Route, type Ui } from './state';
import { type AppStore, openGuest, openHost, openLocal } from './stores';

const STAMP_MS = 1600;
// randomUUID needs a secure context; plain http on a LAN phone test does not have one.
const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

export interface AppOptions { store?: AppStore }

export function mountApp(root: HTMLElement, live: HTMLElement, opts: AppOptions = {}) {
  let ui = initialUi();
  let store: AppStore | null = null;
  let unsub = () => {};
  let lastKey = '';
  let stampTimer = 0;
  let highKey = '';
  let pendingFocus: string | undefined;

  const view = () => store!.getView();
  const send = (cmd: Command) => store?.send(cmd);
  const set = (patch: Partial<Ui>) => {
    ui = { ...ui, ...patch };
    render();
  };

  function useStore(next: AppStore | null) {
    unsub();
    store?.leave?.();
    store = next;
    lastKey = '';
    unsub = next ? next.subscribe(onView) : () => {};
    if (next) onView(next.getView());
    else render();
  }

  function onView(v: View) {
    const d = v.game?.type === 'draft' ? v.game.draft : null;
    const key = eventKey(d?.last ?? null);
    if (d?.last && key !== lastKey) {
      live.textContent = eventText(d, d.last);
      if (d.last.kind === 'sold') {
        ui = { ...ui, stamp: d.last, bid: null };
        clearTimeout(stampTimer);
        stampTimer = window.setTimeout(() => set({ stamp: null }), STAMP_MS);
      }
    }
    lastKey = key;
    if (v.game === null) ui = { ...ui, reveal: { index: 0, shown: false }, voter: 0 };
    render();
  }

  function screen(): Html {
    if (!store) {
      const pages: Record<Route, () => Html> = {
        home: homeScreen,
        howto: howtoScreen,
        join: () => joinScreen(ui),
        host: () => hostScreen(ui),
        custom: () => customScreen(ui),
        setup: homeScreen,
        'imposter-setup': homeScreen,
      };
      return pages[ui.route]();
    }
    const v = view();
    const err = v.error && v.room?.status !== 'error' ? html`<p class="error" role="alert">${v.error}</p>` : '';
    if (v.room && v.room.status !== 'lobby' && v.room.status !== 'playing') return statusScreen(v);
    let body: Html;
    if (v.game?.type === 'draft') {
      const d = v.game.draft;
      body = d.phase.kind === 'showdown' && !ui.stamp ? showdownScreen(v, d) : draftScreen(v, d, ui);
    } else if (v.game?.type === 'imposter') body = imposterScreen(v, v.game.imposter, ui);
    else if (v.room) body = v.room.isHost ? hostLobby(v, ui) : guestLobby(v);
    else body = ui.route === 'imposter-setup' ? imposterSetup(ui) : setupScreen(v, ui);
    return html`${err}${body}`;
  }

  function render() {
    const focusKey = (document.activeElement as HTMLElement | null)?.dataset?.key ?? pendingFocus;
    document.body.classList.toggle('wide', store?.getView().game?.type === 'draft');
    root.innerHTML = screen().s;
    const target = focusKey ? root.querySelector<HTMLElement>(`[data-key="${CSS.escape(focusKey)}"]`) : null;
    target?.focus();
    // Keep the key while the stamp hides the buttons, so focus returns when they come back.
    pendingFocus = target ? undefined : focusKey;
    raisePaddle();
    tick();
    root.querySelectorAll<HTMLElement>('[data-qr]').forEach((el) => {
      QRCode.toString(el.dataset.qr!, { type: 'svg', margin: 0 })
        .then((svg) => (el.innerHTML = svg))
        .catch(() => (el.textContent = 'QR code unavailable. Share the room code instead.'));
    });
  }

  // The page is rebuilt on every view, so replay the raise only when the high bid changes.
  function raisePaddle() {
    const g = store?.getView().game;
    const p = g?.type === 'draft' ? g.draft.phase : null;
    const key = p?.kind === 'bidding' && p.high ? `${p.item.id}:${p.high.seat}:${p.high.amount}` : '';
    const el = root.querySelector<HTMLElement>('.paddle.up');
    if (key && key !== highKey && el) {
      el.classList.remove('up');
      el.getBoundingClientRect();
      el.classList.add('up');
    }
    highKey = key;
  }

  function tick() {
    root.querySelectorAll<HTMLElement>('[data-deadline]').forEach((el) => {
      const s = Math.max(0, Math.ceil((Number(el.dataset.deadline) - Date.now()) / 1000));
      el.textContent = `${s}s`;
    });
  }
  setInterval(tick, 500);

  const settings = (patch: Partial<DraftSettings>) => send({ type: 'settings', settings: patch });

  function setSetting(name: string, value: string) {
    if (name === 'judge') {
      const judge = value as DraftSettings['judge'];
      settings(judge === 'ai' && view().settings.mode === 'custom' ? { judge, mode: 'standard', categoryId: categories[0]?.id ?? '' } : { judge });
    } else if (name === 'mode') {
      const mode = value as DraftSettings['mode'];
      const patch: Partial<DraftSettings> = { mode, scenarioId: null };
      if (mode === 'build' && scenarios[0]) Object.assign(patch, { scenarioId: scenarios[0].id, categoryId: scenarios[0].categoryId });
      if (mode === 'standard') patch.categoryId = categories[0]?.id ?? '';
      const first = loadCustom()[0];
      if (mode === 'custom' && first) send({ type: 'custom', name: first.name, items: first.items });
      else settings(patch);
    } else if (name === 'scenarioId') {
      const sc = scenarios.find((s) => s.id === value);
      if (sc) settings({ scenarioId: sc.id, categoryId: sc.categoryId });
    } else if (name === 'categoryId') settings({ categoryId: value });
    else if (name === 'group') settings({ group: value || null });
    else if (name === 'custom') {
      const c = loadCustom().find((x) => x.id === value);
      if (c) send({ type: 'custom', name: c.name, items: c.items });
    }
    else if (name === 'turnSeconds' || name === 'voteSeconds') settings({ [name]: Number(value) });
  }

  const clicks: Record<string, (el: HTMLElement) => void> = {
    go: (el) => set({ route: el.dataset.to as Route }),
    'go-join': () => (useStore(null), set({ route: 'join' })),
    leave: () => (useStore(null), set({ route: 'home', stamp: null })),
    'play-local': () => {
      ui = { ...ui, route: 'setup' };
      useStore(openLocal());
      if (!view().settings.categoryId && categories[0]) settings({ categoryId: categories[0].id });
    },
    'play-imposter': () => ((ui = { ...ui, route: 'imposter-setup' }), useStore(openLocal())),
    host: () => set({ route: 'host' }),
    'random-pick': () => {
      const s = view().settings;
      // Never "pick" the one already showing.
      const pick = <T extends { id: string }>(list: T[], current: string | null) => {
        const pool = list.length > 1 ? list.filter((x) => x.id !== current) : list;
        return pool[Math.floor(Math.random() * pool.length)];
      };
      if (s.mode === 'build') {
        const sc = pick(scenarios, s.scenarioId);
        if (sc) settings({ scenarioId: sc.id });
      } else if (s.mode === 'custom') {
        const c = pick(loadCustom(), null);
        if (c) setSetting('custom', c.id);
      } else {
        const c = pick(categories, s.categoryId);
        if (c) settings({ categoryId: c.id });
      }
    },
    step: (el) => {
      const key = el.dataset.step as keyof typeof LIMITS;
      const [lo, hi] = LIMITS[key];
      const cur = view().settings[key];
      settings({ [key]: Math.min(hi, Math.max(lo, cur + Number(el.dataset.delta))) });
    },
    'bid-step': (el) => {
      const d = view().game;
      if (d?.type !== 'draft' || d.draft.phase.kind !== 'bidding') return;
      const p = d.draft.phase;
      const min = p.high ? p.high.amount + 1 : 1;
      set({ bid: Math.min(d.draft.drafters[p.turn].money, Math.max(min, (ui.bid ?? min) + Number(el.dataset.delta))) });
    },
    bid: (el) => act({ type: 'bid', seat: turn(), amount: Number(el.dataset.amount) }),
    pass: () => act({ type: 'pass', seat: turn() }),
    skip: () => act({ type: 'skip', seat: turn() }),
    take: () => act({ type: 'take', seat: turn() }),
    judge: (el) => send({ type: 'judgePick', winner: el.dataset.seat === 'tie' ? null : (Number(el.dataset.seat) as Seat) }),
    vote: (el) => send({ type: 'vote', seat: Number(el.dataset.seat) as Seat }),
    reset: () => send({ type: 'reset' }),
    kick: (el) => send({ type: 'kick', playerId: el.dataset.id! }),
    'start-imposter-online': () => send({ type: 'startImposter', hint: ui.imposterHint }),
    'add-player': () => ui.imposterPlayers.length < MAX_PLAYERS && set({ imposterPlayers: [...ui.imposterPlayers, ''] }),
    'drop-player': (el) => set({ imposterPlayers: ui.imposterPlayers.filter((_, i) => i !== Number(el.dataset.i)) }),
    reveal: () => set({ reveal: { ...ui.reveal, shown: true } }),
    hide: () => set({ reveal: { index: ui.reveal.index + 1, shown: false } }),
    'toggle-secret': () => set({ showSecret: !ui.showSecret }),
    'imp-next': () => send({ type: 'imposter', action: { type: 'next' } }),
    'imp-vote': (el) => {
      if (view().room === null) ui = { ...ui, voter: ui.voter + 1 };
      send({ type: 'imposter', action: { type: 'vote', voter: Number(el.dataset.voter), target: Number(el.dataset.target) } });
      render();
    },
    'share-custom': (el) => shareCustom(el.dataset.id!),
    'edit-custom': (el) => {
      const c = loadCustom().find((x) => x.id === el.dataset.id);
      if (c) set({ custom: { name: c.name, items: c.items.join('\n'), error: null, note: null, editing: c.id } });
    },
    'delete-custom': (el) => {
      saveCustom(loadCustom().filter((x) => x.id !== el.dataset.id));
      set({ custom: { ...ui.custom, note: 'Category deleted.', error: null } });
    },
    'save-import': () => {
      if (ui.imported) saveCustom([...loadCustom(), { id: newId(), ...ui.imported }]);
      set({ imported: null, custom: { ...ui.custom, note: 'Saved. Pick Custom mode with a Friend judge to play it.', error: null } });
    },
    'drop-import': () => set({ imported: null }),
  };

  const turn = (): Seat => {
    const g = view().game;
    return g?.type === 'draft' && g.draft.phase.kind !== 'showdown' ? g.draft.phase.turn : 0;
  };
  const act = (action: DraftAction) => {
    ui = { ...ui, bid: null };
    send({ type: 'act', action });
  };

  async function shareCustom(id: string) {
    const c = loadCustom().find((x) => x.id === id);
    if (!c) return;
    const url = shareLink(c);
    try {
      const canShare = 'share' in navigator;
      if (canShare) await navigator.share({ title: c.name, url });
      else await navigator.clipboard.writeText(url);
      set({ custom: { ...ui.custom, note: canShare ? null : 'Link copied. Paste it to a friend.', error: null } });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') set({ custom: { ...ui.custom, note: `Copy this link: ${url}`, error: null } });
    }
  }

  const forms: Record<string, () => void> = {
    'local-start': () => {
      const names = ui.names.map((n, i) => n.trim() || `Drafter ${i + 1}`) as [string, string];
      send({ type: 'startDraft', names });
    },
    'host-start': () => send({ type: 'startDraft' }),
    'imposter-start': () => {
      const players = ui.imposterPlayers.map((n, i) => n.trim() || `Player ${i + 1}`);
      send({ type: 'startImposter', players, hint: ui.imposterHint });
    },
    host: () => {
      const name = ui.join.name.trim();
      if (!name) return set({ join: { ...ui.join, error: 'Enter a name so the room knows who you are.' } });
      ui = { ...ui, join: { ...ui.join, error: null } };
      useStore(openHost(name));
    },
    join: () => {
      const { code, name } = ui.join;
      const error = validateJoin(code, name);
      if (error) return set({ join: { ...ui.join, error } });
      ui = { ...ui, join: { ...ui.join, error: null } };
      useStore(openGuest(code, name.trim()));
    },
    custom: () => {
      const c = ui.custom;
      const items = parseItems(c.items);
      const error = validate(c.name.trim(), items);
      if (error) return set({ custom: { ...c, error, note: null } });
      const list = loadCustom();
      const entry = { id: c.editing ?? newId(), name: c.name.trim(), items };
      saveCustom(c.editing ? list.map((x) => (x.id === c.editing ? entry : x)) : [...list, entry]);
      set({ custom: { name: '', items: '', error: null, editing: null, note: `Saved "${entry.name}". Share it from the list below.` } });
    },
  };

  root.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (el && !(el as HTMLButtonElement).disabled) clicks[el.dataset.action!]?.(el);
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault();
    forms[(e.target as HTMLElement).dataset.form!]?.();
  });
  // Typing updates UI state without a re-render, so the caret never jumps.
  root.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    const d = t.dataset;
    if (d.name) ui = { ...ui, names: ui.names.map((n, i) => (i === Number(d.name) ? t.value : n)) as [string, string] };
    else if (d.player) ui = { ...ui, imposterPlayers: ui.imposterPlayers.map((n, i) => (i === Number(d.player) ? t.value : n)) };
    else if (d.join) ui = { ...ui, join: { ...ui.join, [d.join]: d.join === 'code' ? t.value.replace(/\D/g, '') : t.value } };
    else if (d.custom) ui = { ...ui, custom: { ...ui.custom, [d.custom]: t.value } };
  });
  root.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.type === 'radio') setSetting(t.name, t.value);
    else if (t.dataset.setting) setSetting(t.dataset.setting, t.value);
    else if ('hint' in t.dataset) ui = { ...ui, imposterHint: t.checked };
  });

  // Entry links: #join=1234 and shared categories (#c=...).
  const hash = location.hash;
  const joinCode = /^#join=(\d{4})$/.exec(hash)?.[1];
  const imported = fromHash(hash);
  if (joinCode) ui = { ...ui, route: 'join', join: { ...ui.join, code: joinCode } };
  else if (imported) ui = { ...ui, route: 'custom', imported };
  if (joinCode || imported) history.replaceState(null, '', location.pathname + location.search);

  useStore(opts.store ?? null);
  return { get ui() { return ui; }, render };
}
