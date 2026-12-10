import { describe, expect, it } from 'vitest';
import { buildContent } from './content';
import { decodeCustom, encodeCustom, makeCustom } from './custom';
import { FIX_CONTENT } from './fixture';
import { createLocalStore } from './local';

describe('content', () => {
  it('turns item rows into items with ratings and tags', () => {
    const c = buildContent({ food: [{ id: 'pies', name: 'Pies', stats: ['a', 'b', 'c', 'd'], weights: [0.25, 0.25, 0.25, 0.25], items: [['Apple pie', 1, 2, 3, 4, ['sweet']], ['Pork pie', 5, 6, 7, 8]] }] }, [], []);
    expect(c.categories[0].group).toBe('food');
    expect(c.categories[0].items[1]).toEqual({ id: 'pies:1', name: 'Pork pie', ratings: [5, 6, 7, 8], tags: [] });
  });
});

describe('custom categories', () => {
  it('round-trips through a share link and rejects junk', () => {
    const c = makeCustom(' Snacks ', ['Crisps', ' ', 'Nuts', 'Crisps', 'Café crème']);
    if (typeof c === 'string') throw new Error(c);
    expect(c.items.map((i) => i.name)).toEqual(['Crisps', 'Nuts', 'Café crème']);
    expect(decodeCustom(encodeCustom(c))).toEqual(c);
    expect(decodeCustom('%%%')).toMatch(/broken/);
    expect(makeCustom('X', ['one'])).toMatch(/at least 2/);
  });
});

describe('local store', () => {
  it('runs a pass-and-play draft and friend pick; errors say what to do', () => {
    const store = createLocalStore(FIX_CONTENT, { categoryId: 'fix-tiny', judge: 'friend' });
    store.send({ type: 'startDraft', names: ['Ana', 'Ben'] });
    expect(store.getView().game?.type).toBe('draft');
    store.send({ type: 'settings', settings: { judge: 'ai' } });
    expect(store.getView().error).toMatch(/locked/);
    for (const seat of [0, 1, 1, 0] as const) store.send({ type: 'act', action: { type: 'pass', seat } });
    store.send({ type: 'judgePick', winner: 1 });
    const g = store.getView().game;
    expect(g?.type === 'draft' && g.draft.result?.winner).toBe(1);
    expect(store.getView().error).toBeNull();
  });

  it('custom category forces Friend judge', () => {
    const store = createLocalStore(FIX_CONTENT);
    store.send({ type: 'custom', name: 'Snacks', items: ['A', 'B', 'C'] });
    expect(store.getView().settings).toMatchObject({ mode: 'custom', judge: 'friend', categoryId: 'custom-snacks' });
    store.send({ type: 'startDraft' });
    expect(store.getView().game?.type).toBe('draft');
  });

  it('imposter on one phone shows every secret for tap-to-reveal', () => {
    const store = createLocalStore(FIX_CONTENT);
    store.send({ type: 'startImposter', players: ['A', 'B', 'C'], hint: false });
    const g = store.getView().game;
    expect(g?.type === 'imposter' && g.imposter.secrets.every(Boolean)).toBe(true);
  });
});
