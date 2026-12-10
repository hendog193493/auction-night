// In-memory fake GameStore so the UI can be built before the engine is wired.
// Swap for createLocalStore / createHostStore / createGuestStore later; same interface.
import type { Command, DraftView, GameStore, Item, View } from './types';
import { DEFAULT_SETTINGS } from './types';

const item = (n: number, name: string, tags: string[] = []): Item => ({
  id: `demo:${n}`,
  name,
  ratings: [5 + (n % 4), 4 + (n % 5), 6, 3 + (n % 6)],
  tags,
});

export const SAMPLE_ITEMS: Item[] = [
  item(0, 'Brass pocket watch', ['old']),
  item(1, 'Velvet armchair', ['old', 'comfy']),
  item(2, 'Tin robot'),
  item(3, 'Oil lamp', ['old']),
  item(4, 'Rocking horse', ['comfy']),
];

const draft: DraftView = {
  settings: { ...DEFAULT_SETTINGS, categoryId: 'demo' },
  category: { id: 'demo', name: 'Estate sale finds', stats: ['Charm', 'Value', 'Age', 'Use'] },
  scenarioPrompt: null,
  drafters: [
    { name: 'Sam', money: 14, roster: [{ item: SAMPLE_ITEMS[0], price: 6 }], skipsLeft: 1 },
    { name: 'Alex', money: 17, roster: [{ item: SAMPLE_ITEMS[1], price: 3 }], skipsLeft: 0 },
  ],
  phase: { kind: 'bidding', item: SAMPLE_ITEMS[2], turn: 1, opener: 0, high: { seat: 0, amount: 4 } },
  poolLeft: 20,
  last: { kind: 'sold', item: SAMPLE_ITEMS[1], seat: 1, price: 3 },
  result: null,
};

const base: View = {
  room: null,
  me: null,
  mySeat: null,
  settings: { ...DEFAULT_SETTINGS },
  game: null,
  vote: null,
  deadline: null,
  error: null,
};

/** Ready-made views for each screen. */
export const SAMPLE_VIEWS = {
  setup: base,
  bidding: { ...base, game: { type: 'draft', draft } },
  showdown: {
    ...base,
    game: {
      type: 'draft',
      draft: {
        ...draft,
        phase: { kind: 'showdown' },
        last: null,
        result: { by: 'ai', winner: 0, lines: ['Sam won it on the pocket watch.', 'Alex never recovered from the tin robot.'] },
      },
    },
  },
  lobby: {
    ...base,
    room: {
      code: '4821',
      isHost: true,
      status: 'lobby',
      players: [
        { id: 'h', name: 'Sam', connected: true, seat: 0 },
        { id: 'g1', name: 'Alex', connected: true, seat: 1 },
        { id: 'g2', name: 'Jo', connected: false, seat: null },
      ],
    },
    me: 'h',
    mySeat: 0,
  },
  imposter: {
    ...base,
    game: {
      type: 'imposter',
      imposter: {
        players: ['Sam', 'Alex', 'Jo'],
        phase: 'describe',
        round: 1,
        speaker: 0,
        voted: [false, false, false],
        secrets: [
          { imposter: false, word: 'Lighthouse' },
          { imposter: true, hint: 'By the sea' },
          { imposter: false, word: 'Lighthouse' },
        ],
        result: null,
      },
    },
  },
} satisfies Record<string, View>;

export interface FakeStore extends GameStore {
  /** Every command the UI sent, in order. */
  sent: Command[];
  /** Replace the current view and notify subscribers. */
  set(view: View): void;
}

export function createFakeStore(initial: View = SAMPLE_VIEWS.setup): FakeStore {
  let view = initial;
  const subs = new Set<(v: View) => void>();
  const store: FakeStore = {
    sent: [],
    getView: () => view,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    send(cmd) {
      store.sent.push(cmd);
      if (cmd.type === 'settings') store.set({ ...view, settings: { ...view.settings, ...cmd.settings } });
    },
    set(next) {
      view = next;
      subs.forEach((fn) => fn(view));
    },
  };
  return store;
}
