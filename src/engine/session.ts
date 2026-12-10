// Shared command handling for the local store and the online host.
import type {
  Command, Content, DraftSettings, DraftState, ImposterState, Seat,
} from '../contracts/types';
import { makeCustom } from './custom';
import { applyDraft, createDraft, setFriendResult } from './draft';
import { applyImposter, createImposter } from './imposter';
import { randomSeed } from './rng';

export type Game = { type: 'draft'; state: DraftState } | { type: 'imposter'; state: ImposterState };
export interface Core { settings: DraftSettings; content: Content; game: Game | null }

/** Who sent the command. Local play: seat 'any', player 'any', host true. */
export interface Sender {
  host: boolean;
  seat: Seat | null | 'any';
  player: number | 'any'; // index in the imposter player list
}
export interface Context { names: [string, string]; players: string[]; seed?: number }

export type CoreResult = { ok: true; core: Core } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export function runCommand(core: Core, cmd: Command, from: Sender, ctx: Context): CoreResult {
  const hostOnly = ['settings', 'startDraft', 'startImposter', 'custom', 'reset', 'kick'];
  if (hostOnly.includes(cmd.type) && !from.host) return fail('Only the host can do that.');
  const game = core.game;

  switch (cmd.type) {
    case 'settings':
      if (game) return fail('Settings are locked until this game ends.');
      return { ok: true, core: { ...core, settings: { ...core.settings, ...cmd.settings } } };
    case 'custom': {
      const cat = makeCustom(cmd.name, cmd.items);
      if (typeof cat === 'string') return fail(cat);
      const categories = [...core.content.categories.filter((c) => c.id !== cat.id), cat];
      return {
        ok: true,
        core: { ...core, content: { ...core.content, categories }, settings: { ...core.settings, mode: 'custom', judge: 'friend', categoryId: cat.id } },
      };
    }
    case 'startDraft': {
      const r = createDraft(core.settings, core.content, ctx.names, ctx.seed ?? randomSeed());
      return r.ok ? { ok: true, core: { ...core, game: { type: 'draft', state: r.state } } } : r;
    }
    case 'startImposter': {
      const r = createImposter(ctx.players, core.content.imposter, cmd.hint, ctx.seed ?? randomSeed());
      return r.ok ? { ok: true, core: { ...core, game: { type: 'imposter', state: r.state } } } : r;
    }
    case 'act': {
      if (game?.type !== 'draft') return fail('No draft is running.');
      if (from.seat === null) return fail('Only the two drafters can bid.');
      const action = from.seat === 'any' ? cmd.action : { ...cmd.action, seat: from.seat };
      const r = applyDraft(game.state, action);
      return r.ok ? { ok: true, core: { ...core, game: { type: 'draft', state: r.state } } } : r;
    }
    case 'judgePick': {
      if (game?.type !== 'draft') return fail('No draft is running.');
      if (from.seat !== 'any') return fail('Online games are judged by vote.');
      const r = setFriendResult(game.state, cmd.winner);
      return r.ok ? { ok: true, core: { ...core, game: { type: 'draft', state: r.state } } } : r;
    }
    case 'imposter': {
      if (game?.type !== 'imposter') return fail('No Imposter game is running.');
      let action = cmd.action;
      if (from.player !== 'any') {
        if (action.type === 'vote') action = { ...action, voter: from.player };
        else if (!from.host && game.state.speaker !== from.player) return fail('Wait for your turn to describe.');
      }
      const r = applyImposter(game.state, action);
      return r.ok ? { ok: true, core: { ...core, game: { type: 'imposter', state: r.state } } } : r;
    }
    case 'reset':
      return { ok: true, core: { ...core, game: null } };
    default:
      return fail('That only works in an online room.');
  }
}
