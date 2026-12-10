# Auction Night

A free party draft game for the browser. Two drafters bid on lots, then a judge picks the
better roster. Static site, no server, no accounts. See `docs/SPEC.md` for the rules.

## Run it

```
npm ci
npm run dev     # local dev server
npm test        # engine, judge and room tests
npm run build   # static site in dist/
```

## How the code fits together

- `src/contracts`: shared types and the `GameStore` the UI talks to. `createFakeStore` and
  `SAMPLE_VIEWS` give the UI something to render without the engine.
- `src/engine`: draft rules (pure reducer), Imposter, content loading, custom categories,
  and `createLocalStore` for pass-and-play on one phone.
- `src/judge`: the AI Judge formula (a local formula, no AI calls) and the Friend judge tally.
- `src/net`: online rooms. The host phone holds the real state and sends each device only
  what it may see. PeerJS sits behind a small `Transport` interface; tests use `FakeNetwork`.
- `content/`: categories, scenarios and Imposter words (JSON).

## Using the stores (for the UI)

```ts
import { createLocalStore, createHostStore, createGuestStore, createPeerTransport, loadContent } from './contracts';

const local = createLocalStore(loadContent());
const host = createHostStore({ transport: createPeerTransport(), content: loadContent(), name });
const guest = createGuestStore({ transport: createPeerTransport(), code, name });
// all three: getView(), subscribe(fn), send(command)
```

Rooms use the free public PeerJS signalling server to connect phones; game data then goes
directly between phones.
