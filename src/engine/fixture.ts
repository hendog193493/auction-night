// Small test fixture so tests never depend on content/.
import type { Category, Content, DraftSettings, Item } from '../contracts/types';
import { DEFAULT_SETTINGS } from '../contracts/types';

const items = (prefix: string, n: number): Item[] =>
  Array.from({ length: n }, (_, k) => ({
    id: `${prefix}:${k}`,
    name: `${prefix} lot ${String.fromCharCode(65 + k)}`,
    ratings: [1 + (k % 10), 1 + ((k * 3) % 10), 1 + ((k * 7) % 10), 10 - (k % 10)],
    tags: k % 3 === 0 ? ['round'] : [],
  }));

export const FIX_CAT: Category = {
  id: 'fix-boats', name: 'Secret Boats', group: 'sports',
  stats: ['Speed', 'Style', 'Size', 'Grit'], weights: [0.4, 0.3, 0.2, 0.1], items: items('Boat', 12),
};
export const FIX_TINY: Category = { ...FIX_CAT, id: 'fix-tiny', name: 'Tiny Pool', items: items('Tiny', 2) };

export const FIX_CONTENT: Content = {
  categories: [FIX_CAT, FIX_TINY],
  scenarios: [{ id: 'sc1', prompt: 'Build the best rescue fleet', categoryId: 'fix-boats', weights: [0.1, 0.1, 0.1, 0.7] }],
  imposter: [{ word: 'Lighthouse', hint: 'By the sea' }, { word: 'Volcano', hint: 'Hot mountain' }],
};

export const fixSettings = (over: Partial<DraftSettings> = {}): DraftSettings => ({
  ...DEFAULT_SETTINGS, categoryId: 'fix-boats', ...over,
});
