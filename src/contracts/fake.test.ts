import { describe, expect, it } from 'vitest';
import { createFakeStore, SAMPLE_VIEWS } from './fake';

describe('fake store', () => {
  it('records commands, applies settings and notifies subscribers', () => {
    const store = createFakeStore();
    const seen: number[] = [];
    store.subscribe((v) => seen.push(v.settings.budget));
    store.send({ type: 'settings', settings: { budget: 30 } });
    expect(store.sent).toHaveLength(1);
    expect(store.getView().settings.budget).toBe(30);
    store.set(SAMPLE_VIEWS.bidding);
    expect(seen).toEqual([30, 20]);
  });
});
