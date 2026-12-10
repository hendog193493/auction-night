// Picker data from A's content loader. The UI only shows ids, names and groups.
import { loadContent } from '../contracts';

export const content = loadContent();

export interface CategoryRef { id: string; name: string; group: string }

// shortcut: shows the fake store's demo category until content/ is merged; it cannot start a real game.
export const categories: CategoryRef[] = content.categories.length
  ? content.categories.filter((c) => c.group !== 'custom')
  : [{ id: 'demo', name: 'Estate sale finds', group: 'demo' }];
export const scenarios = content.scenarios;
export const groups = [...new Set(categories.map((c) => c.group))];

export const groupLabel: Record<string, string> = {
  sports: 'Sports', films: 'Films', games: 'Games', food: 'Food', animation: 'Animation',
  fantasy: 'Fantasy', 'fast-food': 'Fast food', trivia: 'Trivia', demo: 'Demo',
};
