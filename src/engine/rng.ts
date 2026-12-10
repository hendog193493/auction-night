/** mulberry32: small seeded PRNG, returns floats in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Derive an independent seed for a named use (shuffle, luck, coin...). */
export function subSeed(seed: number, salt: string): number {
  let h = seed >>> 0;
  for (const c of salt) h = Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0;
  return h;
}

export function shuffle<T>(list: readonly T[], seed: number): T[] {
  const r = rng(seed);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const randomSeed = (): number => Math.floor(Math.random() * 2 ** 32);
