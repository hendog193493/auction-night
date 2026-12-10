// Turns content/ JSON (owned by C) into engine Content. Bundled at build time.
import type { Category, CategoryFile, Content, ImposterPair, ScenarioFile } from '../contracts/types';

export function buildContent(
  groups: Record<string, CategoryFile[]>, scenarios: ScenarioFile[], imposter: ImposterPair[],
): Content {
  const categories: Category[] = Object.entries(groups).flatMap(([group, files]) =>
    files.map((f) => ({
      id: f.id,
      name: f.name,
      group,
      stats: f.stats,
      weights: f.weights,
      items: f.items.map(([name, a, b, c, d, tags], k) => ({ id: `${f.id}:${k}`, name, ratings: [a, b, c, d], tags: tags ?? [] })),
    })));
  return { categories, scenarios, imposter };
}

/** Loads whatever is in content/ (empty until C's branch is merged). */
export function loadContent(): Content {
  const cats = import.meta.glob<CategoryFile[]>('/content/categories/*.json', { eager: true, import: 'default' });
  const sc = import.meta.glob<ScenarioFile[]>('/content/scenarios.json', { eager: true, import: 'default' });
  const imp = import.meta.glob<ImposterPair[]>('/content/imposter.json', { eager: true, import: 'default' });
  const groups = Object.fromEntries(Object.entries(cats).map(([path, list]) => [path.split('/').pop()!.replace('.json', ''), list]));
  return buildContent(groups, Object.values(sc)[0] ?? [], Object.values(imp)[0] ?? []);
}
