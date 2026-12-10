// Shared types for all three terminals. The UI talks to a GameStore only.

export type Four<T> = [T, T, T, T];

// ---------- Content (content/ JSON, owned by C) ----------
/** ["Item name", r1, r2, r3, r4, ["tag"]] */
export type ItemRow = [string, number, number, number, number, string[]?];
export interface CategoryFile {
  id: string;
  name: string;
  stats: Four<string>;
  weights: Four<number>;
  items: ItemRow[];
}
export interface ScenarioFile { id: string; prompt: string; categoryId: string; weights: Four<number> }
export interface ImposterPair { word: string; hint: string }

export interface Item { id: string; name: string; ratings: Four<number> | null; tags: string[] }
export interface Category {
  id: string;
  name: string;
  group: string; // file name: sports, films, ... or "custom"
  stats: Four<string> | null; // null for custom (no ratings)
  weights: Four<number> | null;
  items: Item[];
}
export type Scenario = ScenarioFile;
export interface Content { categories: Category[]; scenarios: Scenario[]; imposter: ImposterPair[] }

// ---------- Settings ----------
export type JudgeKind = 'ai' | 'friend';
export type DraftMode = 'standard' | 'blind' | 'build' | 'custom';
export interface DraftSettings {
  judge: JudgeKind;
  mode: DraftMode;
  /** Ignored for "build" (taken from the scenario) and "blind" (engine picks at random). */
  categoryId: string;
  /** Blind Draft: the engine picks a random rated category from this group (null = any group). */
  group: string | null;
  scenarioId: string | null;
  budget: number;
  rosterSize: number; // 3-5
  skips: number;
  turnSeconds: number; // online only; timeout = pass
  voteSeconds: number; // online friend-judge vote
}
export interface ImposterSettings { hint: boolean; voteSeconds: number }

// ---------- Draft ----------
export type Seat = 0 | 1;
export interface Owned { item: Item; price: number }
export interface Drafter { name: string; money: number; roster: Owned[]; skipsLeft: number }

/**
 * bidding: turn may bid (> high, <= money), pass, or skip (only before any bid).
 * offer:   turn (the funded drafter) may take it for $1 or pass (then it goes free to the
 *          broke drafter, or is discarded if their roster is full). Skip also allowed.
 * take:    turn gets the item at `price` (0 = free) and may only take it or skip.
 */
export type DraftPhase =
  | { kind: 'bidding'; item: Item; turn: Seat; opener: Seat; high: { seat: Seat; amount: number } | null }
  | { kind: 'offer'; item: Item; turn: Seat }
  | { kind: 'take'; item: Item; turn: Seat; price: number }
  | { kind: 'showdown' };

export type DraftAction =
  | { type: 'bid'; seat: Seat; amount: number }
  | { type: 'pass'; seat: Seat }
  | { type: 'skip'; seat: Seat }
  | { type: 'take'; seat: Seat };

/** What just happened, for the "Sold" stamp and log line. */
export type DraftEvent =
  | { kind: 'sold'; item: Item; seat: Seat; price: number }
  | { kind: 'skipped'; item: Item; seat: Seat }
  | { kind: 'discarded'; item: Item };

export interface JudgeResult {
  by: JudgeKind;
  winner: Seat | null; // null = tie (friend judge only)
  lines: string[]; // AI Judge commentary; never numbers
}

/** Full host-side state. Never sent as-is to a device: see DraftView. */
export interface DraftState {
  settings: DraftSettings;
  category: Category;
  scenario: Scenario | null;
  drafters: [Drafter, Drafter];
  phase: DraftPhase;
  pool: Item[]; // remaining, already shuffled
  seed: number;
  nextOpener: Seat;
  nextFree: Seat; // alternates free items when both are broke
  last: DraftEvent | null;
  result: JudgeResult | null;
}

/**
 * What a device sees. Every item has ratings: null (never show numbers or stats).
 * Item ids are opaque. In Blind Draft, category id/name and settings.categoryId are
 * empty until the showdown.
 */
export interface DraftView {
  settings: DraftSettings;
  category: { id: string; name: string | null };
  scenarioPrompt: string | null;
  drafters: [Drafter, Drafter];
  phase: DraftPhase;
  poolLeft: number;
  last: DraftEvent | null;
  result: JudgeResult | null;
}

// ---------- Imposter ----------
export type ImposterAction =
  | { type: 'next' } // current speaker is done
  | { type: 'vote'; voter: number; target: number };

export interface ImposterState {
  players: string[];
  imposter: number;
  word: string;
  hint: string | null; // null when hints are off
  phase: 'describe' | 'vote' | 'result';
  round: 1 | 2;
  speaker: number;
  starter: number;
  votes: (number | null)[];
  caught: boolean | null;
}

/** Your secret: the word, or (for the imposter) the hint, which may be null. */
export type ImposterSecret = { imposter: false; word: string } | { imposter: true; hint: string | null };

export interface ImposterView {
  players: string[];
  phase: ImposterState['phase'];
  round: 1 | 2;
  speaker: number;
  voted: boolean[];
  /** Local (one phone): every player's secret, the UI reveals one at a time. Online: only yours. */
  secrets: (ImposterSecret | null)[];
  result: { imposter: number; word: string; caught: boolean } | null;
}

// ---------- Store (what the UI uses) ----------
export interface PlayerInfo {
  id: string;
  name: string;
  connected: boolean;
  seat: Seat | null; // null = audience
}

export type RoomStatus = 'connecting' | 'lobby' | 'playing' | 'host-left' | 'removed' | 'error';

export interface RoomInfo {
  code: string;
  isHost: boolean;
  status: RoomStatus;
  players: PlayerInfo[];
}

export type GameView =
  | { type: 'draft'; draft: DraftView }
  | { type: 'imposter'; imposter: ImposterView };

export interface View {
  room: RoomInfo | null; // null = local pass-and-play
  me: string | null; // my player id online
  mySeat: Seat | null; // online: my drafter seat; local: null (both seats on this phone)
  settings: DraftSettings;
  game: GameView | null; // null = setup / lobby
  /** Friend-judge online vote: which seat I voted for, and whether I may vote. */
  vote: { canVote: boolean; mine: Seat | null } | null;
  deadline: number | null; // epoch ms on THIS device when the turn timer or vote ends
  error: string | null; // plain sentence, says what to do next
}

export type Command =
  | { type: 'settings'; settings: Partial<DraftSettings> }
  | { type: 'startDraft'; names?: [string, string] } // names for local play
  | { type: 'startImposter'; players?: string[]; hint: boolean } // players for local play
  | { type: 'act'; action: DraftAction } // online: seat is forced to the sender's seat
  | { type: 'imposter'; action: ImposterAction }
  | { type: 'judgePick'; winner: Seat | null } // pass-and-play friend judge (null = tie)
  | { type: 'vote'; seat: Seat } // online friend judge vote
  | { type: 'custom'; name: string; items: string[] } // add a custom category (host/local), then pick it by id
  | { type: 'kick'; playerId: string } // host only
  | { type: 'reset' }; // back to setup / lobby

export interface GameStore {
  getView(): View;
  subscribe(fn: (view: View) => void): () => void;
  send(cmd: Command): void;
}

export const DEFAULT_SETTINGS: DraftSettings = {
  judge: 'ai',
  mode: 'standard',
  categoryId: '',
  group: null,
  scenarioId: null,
  budget: 20,
  rosterSize: 5,
  skips: 1,
  turnSeconds: 20,
  voteSeconds: 30,
};
