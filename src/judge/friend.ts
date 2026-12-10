import type { Seat } from '../contracts/types';

/** Friend judge vote tally. Equal votes (including none) is a tie: null. Never falls back to the AI Judge. */
export function tallyVotes(votes: Iterable<Seat>): Seat | null {
  const n = [0, 0];
  for (const v of votes) n[v]++;
  return n[0] === n[1] ? null : n[0] > n[1] ? 0 : 1;
}
