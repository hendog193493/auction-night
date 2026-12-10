// Pass-and-play on one phone. Same GameStore interface as the fake and online stores.
import type { Command, Content, DraftSettings, GameStore, View } from '../contracts/types';
import { DEFAULT_SETTINGS } from '../contracts/types';
import { draftView } from './draft';
import { imposterView } from './imposter';
import { runCommand, type Core } from './session';

export function createLocalStore(content: Content, settings: Partial<DraftSettings> = {}): GameStore {
  let core: Core = { settings: { ...DEFAULT_SETTINGS, ...settings }, content, game: null };
  let error: string | null = null;
  const subs = new Set<(v: View) => void>();

  const view = (): View => ({
    room: null,
    me: null,
    mySeat: null,
    settings: core.game?.type === 'draft' ? draftView(core.game.state).settings : core.settings,
    game: !core.game ? null
      : core.game.type === 'draft' ? { type: 'draft', draft: draftView(core.game.state) }
        : { type: 'imposter', imposter: imposterView(core.game.state, 'all') },
    vote: null,
    deadline: null,
    error,
  });

  return {
    getView: view,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    send(cmd: Command) {
      const names = cmd.type === 'startDraft' && cmd.names ? cmd.names : (['Player 1', 'Player 2'] as [string, string]);
      const players = cmd.type === 'startImposter' ? cmd.players ?? [] : [];
      const r = runCommand(core, cmd, { host: true, seat: 'any', player: 'any' }, { names, players });
      if (r.ok) core = r.core;
      error = r.ok ? null : r.error;
      const v = view();
      subs.forEach((fn) => fn(v));
    },
  };
}
