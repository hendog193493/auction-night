import { describe, expect, it } from 'vitest';
import type { DraftAction, DraftState, Seat } from '../contracts/types';
import { applyDraft, createDraft, draftView, setFriendResult, timeoutAction } from './draft';
import { FIX_CONTENT, fixSettings } from './fixture';

function start(over = {}, seed = 7): DraftState {
  const r = createDraft(fixSettings(over), FIX_CONTENT, ['Red', 'Blue'], seed);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}
function act(s: DraftState, a: DraftAction): DraftState {
  const r = applyDraft(s, a);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}
const turn = (s: DraftState) => (s.phase as { turn: Seat }).turn;
const kind = (s: DraftState) => s.phase.kind;

describe('bidding', () => {
  it('a pass after a bid sells to the high bidder and the opener alternates', () => {
    let s = start();
    expect(kind(s)).toBe('bidding');
    const opener = turn(s);
    s = act(s, { type: 'bid', seat: opener, amount: 3 });
    s = act(s, { type: 'pass', seat: (1 - opener) as Seat });
    expect(s.drafters[opener].money).toBe(17);
    expect(s.drafters[opener].roster[0].price).toBe(3);
    expect(s.last?.kind).toBe('sold');
    expect(turn(s)).toBe(1 - opener);
  });

  it('opener passes, other may bid; both pass discards', () => {
    let s = start();
    s = act(s, { type: 'pass', seat: 0 });
    expect(turn(s)).toBe(1);
    s = act(s, { type: 'pass', seat: 1 });
    expect(s.last?.kind).toBe('discarded');
    expect(s.drafters[0].roster.length + s.drafters[1].roster.length).toBe(0);
  });

  it('rejects out-of-turn, too-low and over-budget bids', () => {
    const s = start();
    expect(applyDraft(s, { type: 'bid', seat: 1, amount: 2 }).ok).toBe(false);
    const s2 = act(s, { type: 'bid', seat: 0, amount: 5 });
    expect(applyDraft(s2, { type: 'bid', seat: 1, amount: 5 }).ok).toBe(false);
    expect(applyDraft(s2, { type: 'bid', seat: 1, amount: 21 }).ok).toBe(false);
    expect(applyDraft(s2, { type: 'bid', seat: 1, amount: 2.5 }).ok).toBe(false);
  });

  it('skip only before a bid, uses up the skip', () => {
    let s = start();
    s = act(s, { type: 'skip', seat: 0 });
    expect(s.last?.kind).toBe('skipped');
    expect(s.drafters[0].skipsLeft).toBe(0);
    // seat 1 opens next item; seat 0 has no skips
    s = act(s, { type: 'pass', seat: 1 });
    expect(applyDraft(s, { type: 'skip', seat: 0 }).ok).toBe(false);
    s = act(s, { type: 'bid', seat: 0, amount: 1 });
    expect(applyDraft(s, { type: 'skip', seat: 1 }).ok).toBe(false);
  });
});

describe('going broke', () => {
  it('spending everything makes you broke; the funded drafter gets offers, a pass gives it free to the broke drafter', () => {
    let s = start({ budget: 5 });
    s = act(s, { type: 'bid', seat: 0, amount: 5 });
    s = act(s, { type: 'pass', seat: 1 });
    expect(s.drafters[0].money).toBe(0);
    expect(s.phase).toMatchObject({ kind: 'offer', turn: 1 });
    expect(applyDraft(s, { type: 'bid', seat: 0, amount: 1 }).ok).toBe(false);
    s = act(s, { type: 'pass', seat: 1 });
    expect(s.phase).toMatchObject({ kind: 'take', turn: 0, price: 0 });
    // broke drafter may reject with a skip
    s = act(s, { type: 'skip', seat: 0 });
    expect(s.last?.kind).toBe('skipped');
    expect(s.phase).toMatchObject({ kind: 'offer', turn: 1 });
    s = act(s, { type: 'take', seat: 1 });
    expect(s.drafters[1].money).toBe(4);
    s = act(s, { type: 'pass', seat: 1 });
    s = act(s, { type: 'take', seat: 0 });
    expect(s.drafters[0].roster.map((o) => o.price)).toEqual([5, 0]);
  });

  it('both broke: free items alternate, then showdown when full', () => {
    let s = start({ budget: 1, rosterSize: 3, skips: 0 });
    s = act(s, { type: 'bid', seat: 0, amount: 1 });
    s = act(s, { type: 'pass', seat: 1 });
    s = act(s, { type: 'take', seat: 1 }); // offer to 1 for $1
    expect(s.drafters.map((d) => d.money)).toEqual([0, 0]);
    const seats: Seat[] = [];
    while (kind(s) !== 'showdown') {
      expect(s.phase).toMatchObject({ kind: 'take', price: 0 });
      seats.push(turn(s));
      s = act(s, { type: 'take', seat: turn(s) });
    }
    expect(seats).toEqual([0, 1, 0, 1]);
    expect(s.drafters.map((d) => d.roster.length)).toEqual([3, 3]);
  });

  it('broke drafter with a full roster: a pass on the offer discards', () => {
    let s = start({ budget: 3, rosterSize: 3, skips: 0 });
    s = act(s, { type: 'bid', seat: 0, amount: 1 });
    s = act(s, { type: 'pass', seat: 1 });
    s = act(s, { type: 'pass', seat: 1 }); // seat 1 opens and passes
    s = act(s, { type: 'bid', seat: 0, amount: 1 });
    s = act(s, { type: 'pass', seat: 1 });
    s = act(s, { type: 'bid', seat: 0, amount: 1 });
    s = act(s, { type: 'pass', seat: 1 });
    // seat 0 bought every item and is broke with 3 items
    expect(s.drafters[0].roster.length).toBe(3);
    expect(s.drafters[0].money).toBe(0);
    expect(s.phase).toMatchObject({ kind: 'offer', turn: 1 });
    s = act(s, { type: 'pass', seat: 1 });
    expect(s.last?.kind).toBe('discarded');
  });
});

describe('full roster', () => {
  it('the other drafter fills remaining spots at $1, free once at $0', () => {
    let s = start({ budget: 20, rosterSize: 3, skips: 1 });
    // seat 1 wins 3 lots, seat 0 never bids
    while (s.drafters[1].roster.length < 3) {
      if (turn(s) === 0) s = act(s, { type: 'pass', seat: 0 });
      else s = act(s, { type: 'bid', seat: 1, amount: 1 });
      if (kind(s) === 'bidding' && turn(s) === 0 && (s.phase as { high: unknown }).high) s = act(s, { type: 'pass', seat: 0 });
    }
    expect(s.phase).toMatchObject({ kind: 'take', turn: 0, price: 1 });
    expect(applyDraft(s, { type: 'pass', seat: 0 }).ok).toBe(false);
    s = act(s, { type: 'skip', seat: 0 });
    s = act(s, { type: 'take', seat: 0 });
    expect(s.drafters[0].money).toBe(19);
  });

  it('timeout means pass, or take when passing is not allowed', () => {
    const s = start();
    expect(timeoutAction(s)).toEqual({ type: 'pass', seat: 0 });
  });
});

describe('empty pool', () => {
  it('ends the draft with rosters as they are', () => {
    let s = start({ categoryId: 'fix-tiny' });
    s = act(s, { type: 'pass', seat: 0 });
    s = act(s, { type: 'pass', seat: 1 });
    s = act(s, { type: 'bid', seat: 1, amount: 2 });
    s = act(s, { type: 'pass', seat: 0 });
    expect(kind(s)).toBe('showdown');
    expect(s.drafters[0].roster).toHaveLength(0);
    expect(s.result?.by).toBe('ai');
    expect(s.result?.winner).not.toBeNull();
  });
});

describe('setup', () => {
  it('rejects bad settings and AI Judge on custom', () => {
    expect(createDraft(fixSettings({ rosterSize: 6 }), FIX_CONTENT, ['a', 'b'], 1).ok).toBe(false);
    expect(createDraft(fixSettings({ mode: 'custom' }), FIX_CONTENT, ['a', 'b'], 1).ok).toBe(false);
    expect(createDraft(fixSettings({ categoryId: 'nope' }), FIX_CONTENT, ['a', 'b'], 1).ok).toBe(false);
    // Custom mode never falls back to a rated category
    expect(createDraft(fixSettings({ mode: 'custom', judge: 'friend' }), FIX_CONTENT, ['a', 'b'], 1).ok).toBe(false);
  });

  it('build the best uses the scenario category', () => {
    const s = start({ mode: 'build', scenarioId: 'sc1', categoryId: '' });
    expect(s.category.id).toBe('fix-boats');
    expect(draftView(s).scenarioPrompt).toBe('Build the best rescue fleet');
  });

  it('friend judge: pick or tie, never AI', () => {
    let s = start({ judge: 'friend', categoryId: 'fix-tiny' });
    s = act(s, { type: 'pass', seat: 0 });
    s = act(s, { type: 'pass', seat: 1 });
    s = act(s, { type: 'pass', seat: 1 });
    s = act(s, { type: 'pass', seat: 0 });
    expect(kind(s)).toBe('showdown');
    expect(s.result).toBeNull();
    const r = setFriendResult(s, null);
    expect(r.ok && r.state.result).toEqual({ by: 'friend', winner: null, lines: [] });
  });
});

describe('views', () => {
  it('never carry ratings; blind hides category until showdown', () => {
    let s = start({ mode: 'blind', categoryId: '', group: 'sports', judge: 'friend' });
    const v = draftView(s);
    const json = JSON.stringify(v);
    expect(json).not.toMatch(/Secret Boats|Tiny Pool|fix-boats|fix-tiny|ratings":\[|sports|round/);
    expect(v.category.name).toBeNull();
    while (kind(s) !== 'showdown') s = act(s, timeoutAction(s)!);
    expect(draftView(s).category.name).not.toBeNull();
  });
});
