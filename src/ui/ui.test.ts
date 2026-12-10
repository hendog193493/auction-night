// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createFakeStore } from '../contracts';
import { mountApp } from './app';
import { fromHash, parseItems, shareLink, validate } from './custom';
import { DEV_VIEWS } from './dev-views';
import { html } from './html';

function mount(view?: keyof typeof DEV_VIEWS) {
  document.body.innerHTML = '<main id="app"></main><div id="live"></div>';
  const root = document.getElementById('app')!;
  const store = view ? createFakeStore(DEV_VIEWS[view]) : undefined;
  mountApp(root, document.getElementById('live')!, { store });
  return { root, store };
}

const EXPECT: Record<string, string> = {
  setup: 'Who judges the showdown?',
  bidding: 'Bid $5',
  sold: 'Sold to Alex for $3.',
  opening: 'Skip this lot (1 left)',
  offer: 'Buy it for $1',
  take: 'Take it free',
  blind: 'Hidden category',
  'online-turn': 'Your move.',
  'online-wait': 'Waiting for Alex',
  verdict: 'Sam wins.',
  'friend-pick': 'Call it a tie',
  tie: "It's a tie.",
  'audience-vote': 'Vote for the better roster',
  voted: 'You voted for Sam',
  lobby: '4821',
  'guest-lobby': 'Waiting for the host to start.',
  connecting: 'Joining room 4821',
  'host-left': 'The host left',
  removed: 'You were removed',
  'room-error': 'That room code was not found',
  imposter: 'Pass the phone to Sam',
  'imposter-online': 'describe it',
  'imposter-vote': 'who is the imposter?',
  'imposter-result': 'Alex got away with it.',
};

describe('screens', () => {
  it.each(Object.keys(EXPECT))('renders %s', (name) => {
    const { root } = mount(name);
    expect(root.textContent).toContain(EXPECT[name]);
  });

  it('every fixture has an expectation', () => {
    expect(Object.keys(DEV_VIEWS).sort()).toEqual(Object.keys(EXPECT).sort());
  });

  it('home screen offers every way to play', () => {
    const { root } = mount();
    for (const label of ['Play on one phone', 'Host a room', 'Join a room', 'Play Imposter', 'Make a category', 'How to play'])
      expect(root.textContent).toContain(label);
  });

  it('bidding sends the shown amount for the drafter whose turn it is', () => {
    const { root, store } = mount('bidding');
    root.querySelector<HTMLElement>('[data-action="bid-step"][data-delta="1"]')!.click();
    root.querySelector<HTMLElement>('[data-action="bid"]')!.click();
    expect(store!.sent.at(-1)).toEqual({ type: 'act', action: { type: 'bid', seat: 1, amount: 6 } });
  });

  it('audience cannot act on a draft turn', () => {
    const { root } = mount('online-wait');
    expect(root.querySelector('[data-action="bid"]')).toBeNull();
  });

  it('local imposter shows only the revealed secret', () => {
    const { root } = mount('imposter');
    expect(root.textContent).not.toContain('Lighthouse');
    root.querySelector<HTMLElement>('[data-action="reveal"]')!.click();
    expect(root.textContent).toContain('Lighthouse');
    expect(root.textContent).not.toContain('By the sea');
  });

  it('join form explains a bad code', () => {
    const { root } = mount();
    root.querySelector<HTMLElement>('[data-to="join"]')!.click();
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(root.textContent).toContain("Enter the 4-digit code from the host's screen.");
  });

  it('friend judge sends a tie', () => {
    const { root, store } = mount('friend-pick');
    root.querySelector<HTMLElement>('[data-seat="tie"]')!.click();
    expect(store!.sent.at(-1)).toEqual({ type: 'judgePick', winner: null });
  });
});

describe('escaping and custom categories', () => {
  it('escapes names', () => {
    expect(html`<p>${'<img onerror=x>'}</p>`.s).toBe('<p>&lt;img onerror=x&gt;</p>');
  });

  it('round-trips a share link and rejects junk', () => {
    const items = parseItems('a\nb\nc\nd\ne\nf\ng\nh\ni\nj\na\n');
    expect(items).toHaveLength(10);
    const link = shareLink({ id: 'x', name: 'Snacks é', items });
    expect(fromHash(new URL(link).hash)).toEqual({ name: 'Snacks é', items });
    expect(fromHash('#c=bm90IGpzb24')).toBeNull();
    expect(validate('Too few', ['a'])).toMatch(/at least/);
  });
});
