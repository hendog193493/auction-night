// Picker data from C's content files. The UI only needs ids, names and groups.
import type { CategoryFile, ScenarioFile } from '../contracts';

const files = import.meta.glob<CategoryFile[]>('../../content/categories/*.json', { eager: true, import: 'default' });
const scenarioFiles = import.meta.glob<ScenarioFile[]>('../../content/scenarios.json', { eager: true, import: 'default' });

export interface CategoryRef { id: string; name: string; group: string }

const fromFiles: CategoryRef[] = Object.entries(files).flatMap(([path, cats]) => {
  const group = path.split('/').pop()!.replace('.json', '');
  return cats.map((c) => ({ id: c.id, name: c.name, group }));
});

// shortcut: falls back to the fake store's demo category until content/ is merged.
export const categories: CategoryRef[] = fromFiles.length ? fromFiles : [{ id: 'demo', name: 'Estate sale finds', group: 'demo' }];
export const scenarios: ScenarioFile[] = Object.values(scenarioFiles).flat();

export const groupLabel: Record<string, string> = {
  sports: 'Sports', films: 'Films', games: 'Games', food: 'Food', animation: 'Animation',
  fantasy: 'Fantasy', 'fast-food': 'Fast food', trivia: 'Trivia', demo: 'Demo',
};
