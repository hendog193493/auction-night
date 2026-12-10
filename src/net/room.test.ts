import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { View } from '../contracts/types';
import { FIX_CONTENT } from '../engine/fixture';
import { createGuestStore, createHostStore, type RoomStore } from './room';
import { FakeNetwork } from './transport';

const memStorage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

async function room(guests: string[], settings = {}) {
  const net = new FakeNetwork();
  const hostLog: string[] = [];
  const host = createHostStore({ transport: net.device('host'), content: FIX_CONTENT, name: 'Hana', code: '1234', settings: { categoryId: 'fix-boats', ...settings } });
  host.subscribe((v) => hostLog.push(JSON.stringify(v)));
  await host.ready;
  const stores: Record<string, RoomStore> = {};
  const storages: Record<string, ReturnType<typeof memStorage>> = {};
  for (const g of guests) {
    storages[g] = memStorage();
    stores[g] = createGuestStore({ transport: net.device(g), code: '1234', name: g, storage: storages[g] });
    await stores[g].ready;
  }
  return { net, host, stores, storages, hostLog };
}
const seatOf = (v: View) => v.mySeat;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('rooms', () => {
  it('host and first guest are drafters, the rest are audience', async () => {
    const { host, stores } = await room(['Gus', 'Ann']);
    expect(seatOf(host.getView())).toBe(0);
    expect(seatOf(stores.Gus.getView())).toBe(1);
    expect(seatOf(stores.Ann.getView())).toBeNull();
    expect(host.getView().room?.players.map((p) => p.name)).toEqual(['Hana', 'Gus', 'Ann']);
  });

  it('joining a code nobody hosts says what to do', async () => {
    const net = new FakeNetwork();
    const g = createGuestStore({ transport: net.device('x'), code: '9999', name: 'X', storage: memStorage() });
    await expect(g.ready).rejects.toThrow(/Check the code/);
    expect(g.getView().room?.status).toBe('error');
  });

  it('guests can only act for their own seat; settings are host only', async () => {
    const { host, stores } = await room(['Gus', 'Ann']);
    host.send({ type: 'startDraft' });
    const turn = () => (host.getView().game as { draft: { phase: { turn?: number } } }).draft.phase.turn;
    expect(turn()).toBe(0);
    // Gus pretends to be seat 0
    stores.Gus.send({ type: 'act', action: { type: 'bid', seat: 0, amount: 3 } });
    expect(stores.Gus.getView().error).toMatch(/not your turn/);
    stores.Ann.send({ type: 'act', action: { type: 'pass', seat: 0 } });
    expect(stores.Ann.getView().error).toMatch(/Only the two drafters/);
    stores.Gus.send({ type: 'settings', settings: { budget: 99 } });
    expect(stores.Gus.getView().error).toMatch(/Only the host/);
    host.send({ type: 'act', action: { type: 'bid', seat: 1, amount: 2 } }); // forced to seat 0
    expect(turn()).toBe(1);
  });

  it('turn timer: timeout = pass', async () => {
    const { host, stores } = await room(['Gus'], { turnSeconds: 20 });
    host.send({ type: 'startDraft' });
    expect(stores.Gus.getView().deadline).not.toBeNull();
    vi.advanceTimersByTime(20_000); // host times out: opener passes
    vi.advanceTimersByTime(20_000); // guest times out: discarded
    const v = host.getView().game;
    expect(v?.type === 'draft' && v.draft.last?.kind).toBe('discarded');
  });

  it('rejoin with the same token restores the seat; host leaving is explained', async () => {
    const { net, host, stores, storages } = await room(['Gus', 'Ann']);
    stores.Gus.leave();
    expect(host.getView().room?.players.find((p) => p.name === 'Gus')?.connected).toBe(false);
    const again = createGuestStore({ transport: net.device('Gus2'), code: '1234', name: 'Gus', storage: storages.Gus });
    await again.ready;
    expect(again.getView().mySeat).toBe(1);
    expect(host.getView().room?.players).toHaveLength(3);
    host.leave();
    expect(again.getView().room?.status).toBe('host-left');
    expect(again.getView().error).toMatch(/host left/);
  });

  it('removed players cannot come back; their seat goes to the audience', async () => {
    const { net, host, stores, storages } = await room(['Gus', 'Ann']);
    host.send({ type: 'kick', playerId: stores.Gus.getView().me! });
    expect(stores.Gus.getView().room?.status).toBe('removed');
    expect(stores.Ann.getView().mySeat).toBe(1);
    const back = createGuestStore({ transport: net.device('Gus3'), code: '1234', name: 'Gus', storage: storages.Gus });
    await expect(back.ready).rejects.toThrow(/removed/);
    expect(back.getView().room?.status).toBe('removed');
  });
});

function playToShowdown(host: RoomStore, gus: RoomStore) {
  for (let i = 0; i < 100; i++) {
    const g = host.getView().game;
    if (g?.type !== 'draft' || g.draft.phase.kind === 'showdown') return;
    const p = g.draft.phase;
    const who = p.turn === 0 ? host : gus;
    who.send({ type: 'act', action: { type: p.kind === 'take' ? 'take' : p.kind === 'offer' ? 'take' : 'bid', seat: p.turn, amount: 1 } as never });
    const g2 = host.getView().game;
    if (g2?.type === 'draft' && g2.draft.phase.kind === 'bidding' && g2.draft.phase.high) {
      const t = g2.draft.phase.turn;
      (t === 0 ? host : gus).send({ type: 'act', action: { type: 'pass', seat: t } });
    }
  }
}

describe('friend judge online', () => {
  it('audience votes; a tie is a tie, never AI', async () => {
    const { host, stores } = await room(['Gus', 'Ann', 'Bo'], { judge: 'friend' });
    host.send({ type: 'startDraft' });
    playToShowdown(host, stores.Gus);
    expect(host.getView().vote).toEqual({ canVote: false, mine: null });
    host.send({ type: 'vote', seat: 0 });
    expect(host.getView().error).toMatch(/audience votes/);
    stores.Ann.send({ type: 'vote', seat: 0 });
    stores.Ann.send({ type: 'vote', seat: 0 });
    expect(stores.Ann.getView().error).toMatch(/already voted/);
    stores.Bo.send({ type: 'vote', seat: 1 });
    const g = host.getView().game;
    expect(g?.type === 'draft' && g.draft.result).toEqual({ by: 'friend', winner: null, lines: [] });
  });

  it('with no audience the drafters vote; the vote timer closes it', async () => {
    const { host, stores } = await room(['Gus'], { judge: 'friend', voteSeconds: 30 });
    host.send({ type: 'startDraft' });
    playToShowdown(host, stores.Gus);
    expect(stores.Gus.getView().vote?.canVote).toBe(true);
    stores.Gus.send({ type: 'vote', seat: 1 });
    vi.advanceTimersByTime(30_000);
    const g = host.getView().game;
    expect(g?.type === 'draft' && g.draft.result?.winner).toBe(1);
  });
});

describe('secrets never reach the wrong device', () => {
  it('blind draft: no device sees the category until the showdown', async () => {
    const { net, host, stores, hostLog } = await room(['Gus', 'Ann'], { mode: 'blind', judge: 'friend', group: 'sports', categoryId: '' });
    host.send({ type: 'startDraft' });
    const all = () => [...hostLog, ...net.received.get('Gus')!, ...net.received.get('Ann')!].join('\n');
    expect(all()).not.toMatch(/Secret Boats|Tiny Pool|fix-boats|fix-tiny|"ratings":\[/);
    playToShowdown(host, stores.Gus);
    expect(stores.Ann.getView().game?.type === 'draft' && (stores.Ann.getView().game as { draft: { category: { name: string } } }).draft.category.name).toMatch(/Secret Boats|Tiny Pool/);
  });

  it('imposter: only non-imposters get the word, nobody learns who the imposter is', async () => {
    const { net, host, hostLog } = await room(['Gus', 'Ann', 'Bo']);
    host.send({ type: 'startImposter', hint: true });
    const g = host.getView().game;
    if (g?.type !== 'imposter') throw new Error('no game');
    const names = ['host', 'Gus', 'Ann', 'Bo'];
    const logs = names.map((n) => (n === 'host' ? hostLog : net.received.get(n)!).join('\n'));
    const impIdx = logs.findIndex((l) => l.includes('"imposter":true'));
    expect(impIdx).toBeGreaterThanOrEqual(0);
    expect(logs.filter((l) => l.includes('"imposter":true'))).toHaveLength(1);
    const word = FIX_CONTENT.imposter.map((p) => p.word).find((w) => logs.some((l) => l.includes(w)))!;
    expect(logs[impIdx]).not.toContain(word);
    logs.forEach((l, i) => i !== impIdx && expect(l).toContain(word));
  });
});

describe('room robustness', () => {
  it('kicking after an Imposter game does not break the room', async () => {
    const { host, stores } = await room(['Gus', 'Ann', 'Bo']);
    host.send({ type: 'startImposter', hint: true });
    host.send({ type: 'reset' });
    host.send({ type: 'kick', playerId: stores.Bo.getView().me! });
    expect(() => host.send({ type: 'startDraft' })).not.toThrow();
    expect(host.getView().game?.type).toBe('draft');
  });

  it("a guest's rejected startImposter does not reshuffle secrets", async () => {
    const { net, host, stores } = await room(['Gus', 'Ann', 'Bo']);
    host.send({ type: 'startImposter', hint: true });
    const before = JSON.stringify(stores.Ann.getView().game);
    stores.Bo.leave();
    stores.Gus.send({ type: 'startImposter', hint: true });
    expect(stores.Gus.getView().error).toMatch(/Only the host/);
    expect(JSON.stringify(stores.Ann.getView().game)).toBe(before);
    const secrets = new Set(net.received.get('Ann')!.map((m) => JSON.parse(m)).filter((m) => m.view?.game?.type === 'imposter')
      .map((m) => JSON.stringify(m.view.game.imposter.secrets)));
    expect(secrets.size).toBe(1);
  });

  it('malformed guest commands get a plain error and the host keeps going', async () => {
    const { host, stores } = await room(['Gus', 'Ann', 'Bo']);
    host.send({ type: 'startImposter', hint: true });
    stores.Gus.send({ type: 'imposter' } as never);
    expect(stores.Gus.getView().error).toMatch(/try again/);
    expect(host.getView().game?.type).toBe('imposter');
  });
});
