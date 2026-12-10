// UI-local state: navigation, typed names and pass-the-phone steps. Game state lives in the store.
import type { DraftEvent } from '../contracts';

export type Route = 'home' | 'setup' | 'howto' | 'join' | 'host' | 'custom' | 'imposter-setup';

export interface Ui {
  route: Route;
  names: [string, string];
  bid: number | null;
  stamp: DraftEvent | null;
  imposterPlayers: string[];
  imposterHint: boolean;
  reveal: { index: number; shown: boolean };
  voter: number;
  showSecret: boolean;
  join: { code: string; name: string; error: string | null };
  custom: { name: string; items: string; error: string | null; note: string | null; editing: string | null };
  imported: { name: string; items: string[] } | null;
}

export const initialUi = (): Ui => ({
  route: 'home',
  names: ['', ''],
  bid: null,
  stamp: null,
  imposterPlayers: ['', '', ''],
  imposterHint: true,
  reveal: { index: 0, shown: false },
  voter: 0,
  showSecret: false,
  join: { code: '', name: '', error: null },
  custom: { name: '', items: '', error: null, note: null, editing: null },
  imported: null,
});
