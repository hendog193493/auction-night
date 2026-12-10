// Custom categories: typed by players, no ratings (Friend judge only), shareable by link.
import type { Category } from '../contracts/types';

const MAX_ITEMS = 100;
const MAX_LEN = 60;

/** Builds a custom category, or returns an error sentence. Trims and drops blanks and repeats. */
export function makeCustom(name: string, itemNames: string[]): Category | string {
  const title = name.trim().slice(0, MAX_LEN);
  const items = [...new Set(itemNames.map((n) => n.trim().slice(0, MAX_LEN)).filter(Boolean))].slice(0, MAX_ITEMS);
  if (!title) return 'Give your category a name.';
  if (items.length < 2) return 'Add at least 2 items.';
  const id = `custom-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return {
    id, name: title, group: 'custom', stats: null, weights: null,
    items: items.map((n, k) => ({ id: `${id}:${k}`, name: n, ratings: null, tags: [] })),
  };
}

const toB64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

/** Encodes for a share link, e.g. `#c=<code>`. */
export function encodeCustom(c: Category): string {
  return toB64(JSON.stringify({ n: c.name, i: c.items.map((it) => it.name) }));
}

/** Decodes a shared link. Untrusted input: returns an error sentence on anything odd. */
export function decodeCustom(code: string): Category | string {
  try {
    const data: unknown = JSON.parse(fromB64(code));
    const { n, i } = data as { n: unknown; i: unknown };
    if (typeof n !== 'string' || !Array.isArray(i) || !i.every((x) => typeof x === 'string')) throw new Error('bad shape');
    return makeCustom(n, i as string[]);
  } catch {
    return 'That link is broken. Ask your friend to share it again.';
  }
}
