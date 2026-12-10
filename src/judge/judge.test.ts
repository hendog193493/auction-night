import { describe, expect, it } from 'vitest';
import type { Drafter, DraftState, Four, Item } from '../contracts/types';
import { createDraft } from '../engine/draft';
import { FIX_CONTENT, fixSettings } from '../engine/fixture';
import { aiJudge, itemScore, luck, pickWinner, scoreRoster } from './ai';
import { tallyVotes } from './friend';

const W: Four<number> = [0.25, 0.25, 0.25, 0.25];
const it_ = (name: string, r: Four<number>, tags: string[] = []): Item => ({ id: name, name, ratings: r, tags });
const drafter = (items: Item[], money = 0): Drafter => ({ name: 'D', money, skipsLeft: 0, roster: items.map((item) => ({ item, price: 1 })) });

describe('AI Judge terms', () => {
  it('item score is the weighted sum', () => {
    expect(itemScore(it_('a', [10, 0, 0, 0]), [0.4, 0.3, 0.2, 0.1])).toBeCloseTo(4);
  });

  it('base divides by roster size; empty spots count 0', () => {
    const p = scoreRoster(drafter([it_('a', [8, 8, 8, 8])]), W, 4, 0);
    expect(p.base).toBeCloseTo(20); // 10 * 8 / 4
  });

  it('balance: 2 x (avg of best per stat - 6), capped at 8, never negative', () => {
    expect(scoreRoster(drafter([it_('a', [8, 8, 8, 8])]), W, 5, 0).balance).toBeCloseTo(4);
    expect(scoreRoster(drafter([it_('a', [10, 10, 10, 10])]), W, 5, 0).balance).toBe(8);
    expect(scoreRoster(drafter([it_('a', [5, 5, 5, 5])]), W, 5, 0).balance).toBe(0);
  });

  it('weak spot: 3 per stat averaging under 4, max 6; empty roster takes the max', () => {
    expect(scoreRoster(drafter([it_('a', [3, 9, 9, 9]), it_('b', [4, 9, 9, 9])]), W, 5, 0).weak).toBe(3);
    expect(scoreRoster(drafter([it_('a', [1, 1, 1, 9])]), W, 5, 0).weak).toBe(6);
    expect(scoreRoster(drafter([]), W, 5, 0).weak).toBe(6);
  });

  it('chemistry: 2 per pair sharing a tag, pairs counted once, max 6', () => {
    const r = [5, 5, 5, 5] as Four<number>;
    expect(scoreRoster(drafter([it_('a', r, ['x', 'y']), it_('b', r, ['x', 'y'])]), W, 5, 0).chemistry).toBe(2);
    expect(scoreRoster(drafter([it_('a', r, ['x']), it_('b', r, ['x']), it_('c', r, ['x'])]), W, 5, 0).chemistry).toBe(6);
    expect(scoreRoster(drafter(['a', 'b', 'c', 'd'].map((n) => it_(n, r, ['x']))), W, 5, 0).chemistry).toBe(6);
  });

  it('money: 0.1 per dollar, max 2', () => {
    expect(scoreRoster(drafter([], 7), W, 5, 0).money).toBeCloseTo(0.7);
    expect(scoreRoster(drafter([], 40), W, 5, 0).money).toBe(2);
  });

  it('luck is seeded, within -3..3', () => {
    expect(luck(42, 0)).toBe(luck(42, 0));
    for (let s = 0; s < 200; s++) expect(Math.abs(luck(s, 1))).toBeLessThanOrEqual(3);
  });
});

function showdown(seed: number, patch: (s: DraftState) => void): DraftState {
  const r = createDraft(fixSettings(), FIX_CONTENT, ['Red', 'Blue'], seed);
  if (!r.ok) throw new Error(r.error);
  const s = r.state;
  patch(s);
  return s;
}

describe('AI Judge result', () => {
  it('same seed, same result; never a tie; words only', () => {
    const items = FIX_CONTENT.categories[0].items;
    const s = showdown(3, (s) => {
      s.drafters[0].roster = items.slice(0, 5).map((item) => ({ item, price: 1 }));
      s.drafters[1].roster = items.slice(5, 10).map((item) => ({ item, price: 1 }));
    });
    const a = aiJudge(s);
    expect(aiJudge(s)).toEqual(a);
    expect(a.winner === 0 || a.winner === 1).toBe(true);
    expect(a.lines.length).toBeGreaterThanOrEqual(2);
    expect(a.lines.length).toBeLessThanOrEqual(3);
    const text = a.lines.join(' ').replace(/Boat lot [A-Z]/g, '');
    expect(text).not.toMatch(/\d/);
    expect(text).toMatch(/Red|Blue/);
    // each side's best and weakest pick are named
    const named = ['Boat lot A', 'Boat lot B', 'Boat lot C', 'Boat lot D', 'Boat lot E', 'Boat lot F', 'Boat lot G', 'Boat lot H', 'Boat lot I', 'Boat lot J']
      .filter((n) => a.lines.join(' ').includes(n));
    expect(named).toHaveLength(4);
  });

  it('handles one-item and empty rosters', () => {
    const items = FIX_CONTENT.categories[0].items;
    const s = showdown(4, (s) => {
      s.drafters[0].roster = [{ item: items[0], price: 1 }];
    });
    const lines = aiJudge(s).lines.join(' ');
    expect(lines).toContain('Boat lot A');
    expect(lines).toContain('nothing worth judging');
  });

  it('tie on score goes to more money left, then a seeded coin flip', () => {
    expect(pickWinner([10, 12], [9, 0], 0.1)).toBe(1);
    expect(pickWinner([10, 10], [2, 5], 0.1)).toBe(1);
    expect(pickWinner([10, 10], [5, 5], 0.1)).toBe(0);
    expect(pickWinner([10, 10], [5, 5], 0.9)).toBe(1);
  });
});

describe('Friend judge tally', () => {
  it('majority wins; equal votes or no votes is a tie', () => {
    expect(tallyVotes([0, 0, 1])).toBe(0);
    expect(tallyVotes([1])).toBe(1);
    expect(tallyVotes([0, 1])).toBeNull();
    expect(tallyVotes([])).toBeNull();
  });
});
