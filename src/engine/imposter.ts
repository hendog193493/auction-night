// Imposter mode: everyone gets the word except one, who gets the hint (or nothing).
import type { ImposterAction, ImposterPair, ImposterState, ImposterView } from '../contracts/types';
import type { Result } from './draft';
import { rng, subSeed } from './rng';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export function createImposter(players: string[], pairs: ImposterPair[], hint: boolean, seed: number): Result<ImposterState> {
  if (players.length < 3) return fail('Imposter needs at least 3 players. Add more names.');
  if (pairs.length === 0) return fail('No words are loaded. Reload the page and try again.');
  const r = rng(subSeed(seed, 'imposter'));
  const pair = pairs[Math.floor(r() * pairs.length)];
  const starter = Math.floor(r() * players.length);
  return {
    ok: true,
    state: {
      players: [...players],
      imposter: Math.floor(r() * players.length),
      word: pair.word,
      hint: hint ? pair.hint : null,
      phase: 'describe',
      round: 1,
      speaker: starter,
      starter,
      votes: players.map(() => null),
      caught: null,
    },
  };
}

/** Tally now (all voted or the vote timer ended). A tie or no clear top counts as not caught. */
export function closeVote(s: ImposterState): ImposterState {
  const counts = s.players.map((_, i) => s.votes.filter((v) => v === i).length);
  const top = Math.max(...counts);
  const leaders = counts.flatMap((c, i) => (c === top ? [i] : []));
  const caught = top > 0 && leaders.length === 1 && leaders[0] === s.imposter;
  return { ...s, phase: 'result', caught };
}

export function applyImposter(s: ImposterState, action: ImposterAction): Result<ImposterState> {
  if (action.type === 'next') {
    if (s.phase !== 'describe') return fail('Describing is over. Time to vote.');
    const speaker = (s.speaker + 1) % s.players.length;
    if (speaker !== s.starter) return { ok: true, state: { ...s, speaker } };
    if (s.round === 1) return { ok: true, state: { ...s, speaker, round: 2 } };
    return { ok: true, state: { ...s, speaker, phase: 'vote' } };
  }
  if (s.phase !== 'vote') return fail('Voting has not started yet.');
  const { voter, target } = action;
  const valid = (i: number) => Number.isInteger(i) && i >= 0 && i < s.players.length;
  if (!valid(voter) || !valid(target)) return fail('Pick a player from the list.');
  if (voter === target) return fail("You can't vote for yourself. Pick someone else.");
  if (s.votes[voter] !== null) return fail('You already voted.');
  const votes = s.votes.map((v, i) => (i === voter ? target : v));
  const next = { ...s, votes };
  return { ok: true, state: votes.every((v) => v !== null) ? closeVote(next) : next };
}

/** viewer: a player index (online: only their secret) or 'all' (one phone, pass-and-play). */
export function imposterView(s: ImposterState, viewer: number | 'all'): ImposterView {
  const secret = (i: number) => (i === s.imposter ? { imposter: true as const, hint: s.hint } : { imposter: false as const, word: s.word });
  return {
    players: s.players,
    phase: s.phase,
    round: s.round,
    speaker: s.speaker,
    voted: s.votes.map((v) => v !== null),
    secrets: s.players.map((_, i) => (viewer === 'all' || viewer === i ? secret(i) : null)),
    result: s.phase === 'result' ? { imposter: s.imposter, word: s.word, caught: !!s.caught } : null,
  };
}
