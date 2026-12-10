// AI Judge: a local formula, no AI calls. Numbers stay in here; only words go out.
import type { Drafter, DraftState, Four, Item, JudgeResult, Seat } from '../contracts/types';
import { rng, subSeed } from '../engine/rng';

const STATS: number[] = [0, 1, 2, 3];

export function itemScore(item: Item, weights: Four<number>): number {
  const r = item.ratings ?? [0, 0, 0, 0];
  return STATS.reduce((sum, i) => sum + weights[i] * r[i], 0);
}

/** Seeded luck in [-3, 3]; same seed and seat, same result. */
export function luck(seed: number, seat: Seat): number {
  return rng(subSeed(seed, `luck${seat}`))() * 6 - 3;
}

export interface ScoreParts { base: number; balance: number; weak: number; chemistry: number; money: number; luck: number; total: number }

export function scoreRoster(d: Drafter, weights: Four<number>, rosterSize: number, luckValue: number): ScoreParts {
  const items = d.roster.map((o) => o.item);
  const ratings = items.map((it) => it.ratings ?? ([0, 0, 0, 0] as Four<number>));
  const base = (10 * items.reduce((s, it) => s + itemScore(it, weights), 0)) / rosterSize;
  const best = STATS.map((i) => Math.max(0, ...ratings.map((r) => r[i])));
  const balance = Math.min(8, 2 * Math.max(0, best.reduce((a, b) => a + b, 0) / 4 - 6));
  // An empty roster averages 0 in every stat, so it takes the full weak-spot penalty.
  const avg = STATS.map((i) => (ratings.length ? ratings.reduce((s, r) => s + r[i], 0) / ratings.length : 0));
  const weak = Math.min(6, 3 * avg.filter((a) => a < 4).length);
  let pairs = 0;
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++)
      if (items[i].tags.some((t) => items[j].tags.includes(t))) pairs++;
  const chemistry = Math.min(6, 2 * pairs);
  const money = Math.min(2, 0.1 * d.money);
  const total = base + balance - weak + chemistry + money + luckValue;
  return { base, balance, weak, chemistry, money, luck: luckValue, total };
}

const CLOSE = 3;
const CLEAR = 10;

const WIN_LINES = {
  close: [
    '{w} edged it. This one could have gone either way.',
    'A photo finish, and {w} gets the nod.',
    'Hardly anything in it, but the gavel falls for {w}.',
  ],
  clear: [
    '{w} takes it, and not by luck.',
    'A clear call for {w}. The better roster won.',
    '{w} built the stronger side and it showed.',
  ],
  big: [
    '{w} ran away with this one.',
    'Not close. {w} owned the room.',
    'A rout. {w} could have stopped bidding early.',
  ],
};
const BEST_LINES = [
  '{best} was the pick of the night for {name}.',
  'Getting {best} set the tone for {name}.',
  '{name} will be glad they paid up for {best}.',
];
const WEAK_LINES = [
  '{weak} held {name} back.',
  '{name} would like {weak} back.',
  '{weak} was the lot {name} should have let go.',
];
const EMPTY_LINE = '{name} went home with nothing worth judging.';

const fill = (t: string, vars: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');

/** Higher score wins; tie: more money left, then the seeded coin (0..1). */
export function pickWinner(scores: number[], money: number[], coin: number): Seat {
  if (Math.abs(scores[0] - scores[1]) > 1e-9) return scores[0] > scores[1] ? 0 : 1;
  if (money[0] !== money[1]) return money[0] > money[1] ? 0 : 1;
  return coin < 0.5 ? 0 : 1;
}

export function aiJudge(s: DraftState): JudgeResult {
  const weights = s.scenario?.weights ?? s.category.weights;
  if (!weights) throw new Error('AI Judge needs a rated category');
  const scores = ([0, 1] as Seat[]).map((seat) =>
    scoreRoster(s.drafters[seat], weights, s.settings.rosterSize, luck(s.seed, seat)).total);
  const r = rng(subSeed(s.seed, 'judge'));
  const winner = pickWinner(scores, [s.drafters[0].money, s.drafters[1].money], r());

  const margin = Math.abs(scores[0] - scores[1]);
  const band = margin < CLOSE ? 'close' : margin < CLEAR ? 'clear' : 'big';
  const pick = (list: string[]) => list[Math.floor(r() * list.length)];
  const loser = winner === 0 ? 1 : 0;
  const ranked = (d: Drafter) => [...d.roster].sort((a, b) => itemScore(b.item, weights) - itemScore(a.item, weights));
  const w = s.drafters[winner];
  const l = s.drafters[loser];
  const wr = ranked(w);
  const lr = ranked(l);
  const lines = [fill(pick(WIN_LINES[band]), { w: w.name })];
  lines.push(wr.length ? fill(pick(BEST_LINES), { best: wr[0].item.name, name: w.name }) : fill(EMPTY_LINE, { name: w.name }));
  lines.push(lr.length ? fill(pick(WEAK_LINES), { weak: lr[lr.length - 1].item.name, name: l.name }) : fill(EMPTY_LINE, { name: l.name }));
  return { by: 'ai', winner, lines };
}
