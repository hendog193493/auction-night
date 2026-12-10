// Custom categories: saved on this device, shared by link (#c=...).
export interface CustomCategory { id: string; name: string; items: string[] }

const KEY = 'auction-night:custom';
export const LIMITS = { name: 60, item: 60, minItems: 10, maxItems: 80 };

export function loadCustom(): CustomCategory[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((c) => validate(c.name, c.items) === null) : [];
  } catch {
    return [];
  }
}

export function saveCustom(list: CustomCategory[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

/** Returns an error sentence, or null when the category is usable. */
export function validate(name: unknown, items: unknown): string | null {
  if (typeof name !== 'string' || !name.trim()) return 'Give the category a name.';
  if (name.length > LIMITS.name) return `Keep the name under ${LIMITS.name} characters.`;
  if (!Array.isArray(items) || items.some((i) => typeof i !== 'string')) return 'Add one item per line.';
  if (items.length < LIMITS.minItems) return `Add at least ${LIMITS.minItems} items, one per line.`;
  if (items.length > LIMITS.maxItems) return `Keep it to ${LIMITS.maxItems} items or fewer.`;
  if (items.some((i) => i.length > LIMITS.item)) return `Keep each item under ${LIMITS.item} characters.`;
  return null;
}

export const parseItems = (text: string) => [...new Set(text.split('\n').map((s) => s.trim()).filter(Boolean))];

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export const shareLink = (c: CustomCategory) =>
  `${location.origin}${location.pathname}#c=${b64(JSON.stringify({ n: c.name, i: c.items }))}`;

/** Reads a shared category from a URL hash; null if missing or invalid. */
export function fromHash(hash: string): Omit<CustomCategory, 'id'> | null {
  const m = /^#c=([\w-]{1,20000})$/.exec(hash);
  if (!m) return null;
  try {
    const { n, i } = JSON.parse(unb64(m[1]));
    return validate(n, i) === null ? { name: n, items: i } : null;
  } catch {
    return null;
  }
}
