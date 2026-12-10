// Fixtures for every screen, loaded with ?view=name in dev and used by the smoke test.
import type { DraftView, ImposterView, View } from '../contracts';
import { SAMPLE_ITEMS, SAMPLE_VIEWS } from '../contracts';

const draftOf = (v: View) => (v.game as { type: 'draft'; draft: DraftView }).draft;
const bidding = SAMPLE_VIEWS.bidding as View;
const show = SAMPLE_VIEWS.showdown as View;
const lobby = SAMPLE_VIEWS.lobby as View;
const imp = (SAMPLE_VIEWS.imposter.game as { type: 'imposter'; imposter: ImposterView }).imposter;

const withDraft = (v: View, patch: Partial<DraftView>, extra: Partial<View> = {}): View => ({
  ...v,
  ...extra,
  game: { type: 'draft', draft: { ...draftOf(v), ...patch } },
});
const withImp = (patch: Partial<ImposterView>, extra: Partial<View> = {}): View => ({
  ...SAMPLE_VIEWS.imposter,
  ...extra,
  game: { type: 'imposter', imposter: { ...imp, ...patch } },
});
const room = (status: NonNullable<View['room']>['status'], isHost = false): View => ({
  ...lobby,
  room: { ...lobby.room!, status, isHost },
  me: 'g2',
  mySeat: null,
});
const guest = { room: { ...lobby.room!, isHost: false, status: 'playing' as const }, me: 'g1', mySeat: 1 as const };
const audience = { room: { ...lobby.room!, isHost: false, status: 'playing' as const }, me: 'g2', mySeat: null };

export const DEV_VIEWS: Record<string, View> = {
  setup: SAMPLE_VIEWS.setup,
  bidding: withDraft(bidding, { last: null }),
  sold: bidding,
  opening: withDraft(bidding, { last: null, phase: { kind: 'bidding', item: SAMPLE_ITEMS[3], turn: 0, opener: 0, high: null } }),
  offer: withDraft(bidding, { last: null, phase: { kind: 'offer', item: SAMPLE_ITEMS[3], turn: 0 } }),
  take: withDraft(bidding, { last: null, phase: { kind: 'take', item: SAMPLE_ITEMS[4], turn: 1, price: 0 } }),
  blind: withDraft(bidding, { last: null, category: { ...draftOf(bidding).category, name: null } }),
  'online-turn': withDraft(bidding, { last: null }, { ...guest, deadline: Date.now() + 20_000 }),
  'online-wait': withDraft(bidding, { last: null }, { ...audience, deadline: Date.now() + 20_000 }),
  verdict: show,
  'friend-pick': withDraft(show, { result: null, settings: { ...draftOf(show).settings, judge: 'friend' } }),
  tie: withDraft(show, { result: { by: 'friend', winner: null, lines: [] } }),
  'audience-vote': withDraft(
    show,
    { result: null, settings: { ...draftOf(show).settings, judge: 'friend' } },
    { ...audience, vote: { canVote: true, mine: null }, deadline: Date.now() + 30_000 },
  ),
  voted: withDraft(
    show,
    { result: null, settings: { ...draftOf(show).settings, judge: 'friend' } },
    { ...audience, vote: { canVote: true, mine: 0 }, deadline: Date.now() + 30_000 },
  ),
  lobby,
  'guest-lobby': { ...room('lobby'), mySeat: null },
  connecting: room('connecting'),
  'host-left': room('host-left'),
  removed: room('removed'),
  'room-error': { ...room('error'), error: 'That room code was not found. Check the code with the host and try again.' },
  imposter: SAMPLE_VIEWS.imposter,
  'imposter-online': withImp(
    { secrets: [null, { imposter: true, hint: 'By the sea' }, null], speaker: 1 },
    { room: { ...lobby.room!, isHost: false, status: 'playing' }, me: 'g1' },
  ),
  'imposter-vote': withImp({ phase: 'vote', round: 2 }),
  'imposter-result': withImp({ phase: 'result', result: { imposter: 1, word: 'Lighthouse', caught: false } }),
};
