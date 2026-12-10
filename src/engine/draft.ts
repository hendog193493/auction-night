// Draft rules as a pure reducer: (state, action) -> new state or a plain error.
import type {
  Content, DraftAction, DraftEvent, DraftSettings, DraftState, DraftView, Item, JudgeResult, Seat,
} from '../contracts/types';
import { aiJudge } from '../judge/ai';
import { shuffle, subSeed, rng } from './rng';

export type Result<T> = { ok: true; state: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
export const other = (s: Seat): Seat => (s === 0 ? 1 : 0);
const isWhole = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;

export function createDraft(
  settings: DraftSettings, content: Content, names: [string, string], seed: number,
): Result<DraftState> {
  if (!isWhole(settings.rosterSize, 3, 5)) return fail('Pick a roster size from 3 to 5.');
  if (!isWhole(settings.budget, 1, 1000)) return fail('Pick a budget of at least $1.');
  if (!isWhole(settings.skips, 0, 10)) return fail('Pick from 0 to 10 skips.');
  if (settings.judge === 'ai' && settings.mode === 'custom') return fail('Custom categories need a Friend judge. Switch the judge to Friend judge.');

  let scenario = null;
  let category;
  if (settings.mode === 'build') {
    scenario = content.scenarios.find((s) => s.id === settings.scenarioId) ?? null;
    if (!scenario) return fail('Pick a scenario first.');
    const id = scenario.categoryId;
    category = content.categories.find((c) => c.id === id);
  } else if (settings.mode === 'blind') {
    const choices = content.categories.filter((c) => c.stats && (!settings.group || c.group === settings.group));
    category = choices[Math.floor(rng(subSeed(seed, 'blind'))() * choices.length)];
  } else {
    category = content.categories.find((c) => c.id === settings.categoryId);
  }
  if (!category) return fail('That category is missing. Pick another one.');
  if (settings.mode === 'custom' && category.group !== 'custom') return fail('Make a custom category first, or pick another mode.');
  if (settings.judge === 'ai' && !category.weights) return fail('This category has no ratings. Switch the judge to Friend judge.');

  const drafter = (name: string) => ({ name, money: settings.budget, roster: [], skipsLeft: settings.skips });
  const state: DraftState = {
    settings,
    category,
    scenario,
    drafters: [drafter(names[0]), drafter(names[1])],
    phase: { kind: 'showdown' },
    // Opaque ids so ids never hint at the category (Blind Draft).
    pool: shuffle(category.items, subSeed(seed, 'pool')).map((it, k) => ({ ...it, id: `i${k}` })),
    seed,
    nextOpener: 0,
    nextFree: 0,
    last: null,
    result: null,
  };
  return { ok: true, state: reveal(state) };
}

/** Reveal the next item and pick the phase from money, open spots and the pool. Mutates s. */
function reveal(s: DraftState): DraftState {
  const size = s.settings.rosterSize;
  const open = ([0, 1] as Seat[]).filter((i) => s.drafters[i].roster.length < size);
  const funded = (i: Seat) => s.drafters[i].money > 0;
  if (open.length === 0 || s.pool.length === 0) return toShowdown(s);
  const item = s.pool.shift() as Item;

  if (open.length === 2) {
    if (funded(0) && funded(1)) {
      const opener = s.nextOpener;
      s.nextOpener = other(opener);
      s.phase = { kind: 'bidding', item, turn: opener, opener, high: null };
    } else if (funded(0) || funded(1)) {
      s.phase = { kind: 'offer', item, turn: funded(0) ? 0 : 1 };
    } else {
      s.phase = { kind: 'take', item, turn: s.nextFree, price: 0 };
      s.nextFree = other(s.nextFree);
    }
    return s;
  }
  const seat = open[0];
  if (!funded(seat)) s.phase = { kind: 'take', item, turn: seat, price: 0 };
  else if (funded(other(seat))) s.phase = { kind: 'take', item, turn: seat, price: 1 };
  else s.phase = { kind: 'offer', item, turn: seat }; // a pass discards: the broke roster is full
  return s;
}

function toShowdown(s: DraftState): DraftState {
  s.phase = { kind: 'showdown' };
  if (s.settings.judge === 'ai') s.result = aiJudge(s);
  return s;
}

function settle(s: DraftState, event: DraftEvent): DraftState {
  if (event.kind === 'sold') {
    const d = s.drafters[event.seat];
    d.money -= event.price;
    d.roster.push({ item: event.item, price: event.price });
  }
  if (event.kind === 'skipped') s.drafters[event.seat].skipsLeft -= 1;
  s.last = event;
  return reveal(s);
}

export function applyDraft(prev: DraftState, action: DraftAction): Result<DraftState> {
  const p = prev.phase;
  if (p.kind === 'showdown') return fail('The draft is over.');
  if (action.seat !== p.turn) return fail("It's not your turn. Wait for the other drafter.");
  const s = structuredClone(prev);
  const me = s.drafters[action.seat];
  const item = p.item;
  const skip = (): Result<DraftState> =>
    me.skipsLeft > 0 ? { ok: true, state: settle(s, { kind: 'skipped', item, seat: action.seat }) } : fail('You have no skips left.');

  if (p.kind === 'bidding') {
    const phase = s.phase as typeof p;
    if (action.type === 'bid') {
      const min = (p.high?.amount ?? 0) + 1;
      if (!Number.isInteger(action.amount) || action.amount < min) return fail(`Bid at least $${min}.`);
      if (action.amount > me.money) return fail(`You only have $${me.money}. Bid less or pass.`);
      phase.high = { seat: action.seat, amount: action.amount };
      phase.turn = other(action.seat);
      return { ok: true, state: s };
    }
    if (action.type === 'pass') {
      if (p.high) return { ok: true, state: settle(s, { kind: 'sold', item, seat: p.high.seat, price: p.high.amount }) };
      if (p.turn === p.opener) {
        phase.turn = other(p.turn);
        return { ok: true, state: s };
      }
      return { ok: true, state: settle(s, { kind: 'discarded', item }) };
    }
    if (action.type === 'skip') return p.high ? fail('You can only skip before anyone bids.') : skip();
    return fail('Bid, pass or skip.');
  }

  if (p.kind === 'offer') {
    if (action.type === 'take') return { ok: true, state: settle(s, { kind: 'sold', item, seat: action.seat, price: 1 }) };
    if (action.type === 'skip') return skip();
    if (action.type === 'pass') {
      const broke = other(action.seat);
      if (s.drafters[broke].roster.length >= s.settings.rosterSize) return { ok: true, state: settle(s, { kind: 'discarded', item }) };
      s.phase = { kind: 'take', item, turn: broke, price: 0 };
      return { ok: true, state: s };
    }
    return fail('Take it for $1, pass or skip.');
  }

  // take
  if (action.type === 'take') return { ok: true, state: settle(s, { kind: 'sold', item, seat: action.seat, price: p.price }) };
  if (action.type === 'skip') return skip();
  return fail('Take it or use a skip.');
}

/** What a turn timeout does: pass, or take the item when passing is not allowed. */
export function timeoutAction(s: DraftState): DraftAction | null {
  const p = s.phase;
  if (p.kind === 'showdown') return null;
  return p.kind === 'take' ? { type: 'take', seat: p.turn } : { type: 'pass', seat: p.turn };
}

/** Friend judge result (pass-and-play pick or vote tally). null winner = tie. */
export function setFriendResult(prev: DraftState, winner: Seat | null): Result<DraftState> {
  if (prev.phase.kind !== 'showdown') return fail('Finish the draft first.');
  if (prev.settings.judge !== 'friend') return fail('The AI Judge decides this game.');
  if (prev.result) return fail('The winner is already decided.');
  const result: JudgeResult = { by: 'friend', winner, lines: [] };
  return { ok: true, state: { ...prev, result } };
}

export function draftView(s: DraftState): DraftView {
  const hidden = s.settings.mode === 'blind' && s.phase.kind !== 'showdown';
  // Tags can hint at a hidden category, so Blind Draft drops them too.
  const hideItem = (it: Item): Item => ({ ...it, ratings: null, tags: hidden ? [] : it.tags });
  const p = s.phase;
  return {
    settings: { ...s.settings, categoryId: hidden ? '' : s.category.id, group: hidden ? null : s.settings.group },
    category: { id: hidden ? '' : s.category.id, name: hidden ? null : s.category.name },
    scenarioPrompt: s.scenario?.prompt ?? null,
    drafters: s.drafters.map((d) => ({ ...d, roster: d.roster.map((o) => ({ ...o, item: hideItem(o.item) })) })) as DraftView['drafters'],
    phase: p.kind === 'showdown' ? p : { ...p, item: hideItem(p.item) },
    poolLeft: s.pool.length,
    last: s.last && { ...s.last, item: hideItem(s.last.item) },
    result: s.result,
  };
}
