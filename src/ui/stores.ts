// The only place the UI creates stores.
// shortcut: fake stores until A ships createLocalStore / createHostStore / createGuestStore; swap them in here.
import type { GameStore } from '../contracts';
import { createFakeStore, SAMPLE_VIEWS } from '../contracts';

export const openLocal = (): GameStore => createFakeStore();

export const openHost = (): GameStore => createFakeStore(SAMPLE_VIEWS.lobby);

export const openGuest = (code: string, name: string): GameStore => {
  const room = SAMPLE_VIEWS.lobby.room;
  return createFakeStore({
    ...SAMPLE_VIEWS.lobby,
    room: { ...room, code, isHost: false, players: room.players.map((p) => (p.id === 'g2' ? { ...p, name } : p)) },
    me: 'g2',
    mySeat: null,
  });
};
