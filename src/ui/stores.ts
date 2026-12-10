// The only place the UI creates stores.
import type { GameStore } from '../contracts';
import { createGuestStore, createHostStore, createLocalStore, createPeerTransport } from '../contracts';
import { content } from './content';

export type AppStore = GameStore & { leave?: () => void };

export const openLocal = (): AppStore => createLocalStore(content);

export const openHost = (name: string): AppStore => createHostStore({ transport: createPeerTransport(), content, name });

export const openGuest = (code: string, name: string): AppStore => createGuestStore({ transport: createPeerTransport(), code, name });
