import { describe, expect, it } from 'vitest';
import type { ImposterState } from '../contracts/types';
import { FIX_CONTENT } from './fixture';
import { applyImposter, createImposter, imposterView } from './imposter';

function start(hint = true): ImposterState {
  const r = createImposter(['A', 'B', 'C', 'D'], FIX_CONTENT.imposter, hint, 5);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}
const ok = (r: ReturnType<typeof applyImposter>) => {
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

describe('imposter', () => {
  it('needs 3+ players', () => {
    expect(createImposter(['A', 'B'], FIX_CONTENT.imposter, true, 1).ok).toBe(false);
  });

  it('two rounds of describing, then vote; imposter caught by majority', () => {
    let s = start();
    for (let i = 0; i < 8; i++) s = ok(applyImposter(s, { type: 'next' }));
    expect(s.phase).toBe('vote');
    const imp = s.imposter;
    const others = [0, 1, 2, 3].filter((i) => i !== imp);
    for (const v of others) s = ok(applyImposter(s, { type: 'vote', voter: v, target: imp }));
    expect(applyImposter(s, { type: 'vote', voter: others[0], target: imp }).ok).toBe(false);
    s = ok(applyImposter(s, { type: 'vote', voter: imp, target: others[0] }));
    expect(s.phase).toBe('result');
    expect(s.caught).toBe(true);
  });

  it('a tied vote means the imposter wins', () => {
    let s: ImposterState = { ...start(), phase: 'vote' };
    const imp = s.imposter;
    const [a, b, c] = [0, 1, 2, 3].filter((i) => i !== imp);
    s = ok(applyImposter(s, { type: 'vote', voter: a, target: imp }));
    s = ok(applyImposter(s, { type: 'vote', voter: b, target: imp }));
    s = ok(applyImposter(s, { type: 'vote', voter: c, target: a }));
    s = ok(applyImposter(s, { type: 'vote', voter: imp, target: a }));
    expect(s.caught).toBe(false);
  });

  it('views: imposter gets the hint (or nothing), never the word; others only see their own', () => {
    const s = start(false);
    const impView = JSON.stringify(imposterView(s, s.imposter));
    expect(impView).not.toContain(s.word);
    expect(imposterView(s, s.imposter).secrets[s.imposter]).toEqual({ imposter: true, hint: null });
    const other = (s.imposter + 1) % 4;
    const v = imposterView(s, other);
    expect(v.secrets.filter(Boolean)).toHaveLength(1);
    expect(JSON.stringify(v)).not.toContain('"imposter":true');
  });
});
