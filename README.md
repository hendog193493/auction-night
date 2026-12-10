# Auction Night

A free party draft game for the browser. Two drafters bid on lots from one category, then a
judge picks the better roster. No accounts, ads or server. Works offline once loaded, and
installs on an iPhone home screen. The full rules are in `docs/SPEC.md`.

## Run it on your computer

You need Node 22.

```
npm ci            # install
npm run dev       # play at the address it prints
npm test          # engine, judge, room and screen tests
npm run validate  # check the content files
npm run build     # build the site into dist/
npm run preview   # serve the built site
```

To try it on a phone on the same Wi-Fi, run `npm run dev -- --host` and open the
"Network" address it prints.

## Publish it on GitHub Pages

1. Create a GitHub repository and push the `main` branch to it.
2. On GitHub, open Settings, then Pages. Under "Build and deployment", set Source to
   "GitHub Actions".
3. Every push to `main` now runs the tests and the content check, builds the site and
   publishes it. The Actions tab shows progress. The site address appears on the Pages
   settings screen, usually `https://<your-name>.github.io/<repo-name>/`.

If a check fails, the site is not updated. Open the failed run in the Actions tab to see why.

## Add it to an iPhone home screen

1. Open the site in Safari.
2. Tap the Share button, then "Add to Home Screen", then "Add".
3. Open it from the new icon. Games on one phone work without a connection after the first
   visit. Online rooms need a connection.

## Online rooms

The host taps "Host a room" and gets a 4-digit code and a QR code. Others scan the QR code
or tap "Join a room" and enter the code. The first two people are the drafters and everyone
else is the audience. If someone drops out, they can join again with the same code on the
same phone and get their seat back. The host's phone runs the game, so if the host closes
the page, the room ends.

Phones find each other through the free public PeerJS server, then talk to each other
directly.

## Edit or add categories

Categories live in `content/categories/<group>.json`, one file per group (sports, films,
games, food, animation, fantasy, fast-food, trivia). Each file is a list of categories:

```json
{
  "id": "pizza-toppings",
  "name": "Pizza toppings",
  "stats": ["Taste", "Crowd appeal", "Texture", "Goes with anything"],
  "weights": [0.4, 0.3, 0.15, 0.15],
  "items": [
    ["Pepperoni", 8, 9, 7, 8, ["meat"]],
    ["Mushroom", 6, 6, 6, 7, []]
  ]
}
```

- `id` must be unique, lowercase, with dashes.
- `stats` has 4 names. `weights` has 4 numbers that add up to 1.
- Each item is a name, 4 whole-number ratings from 1 to 10 (one per stat), then 0 to 2 tags.
  Items that share a tag score a small bonus together.
- Give each category at least 24 items. Prefer things that won't go out of date.
- Players never see ratings or stats. Only the AI Judge uses them.

Scenarios for Build the Best are in `content/scenarios.json`. Imposter word pairs are in
`content/imposter.json`.

After any edit, run `npm run validate`. It names the file and item for each problem. Then
push to `main` to publish.

Players can also make their own categories in the app with "Make a category". Those stay
on their phone, can be shared by link, and always use a Friend judge.

## How the code fits together

- `src/contracts`: shared types and the `GameStore` the screens talk to.
- `src/engine`: draft rules (a pure reducer), Imposter, content loading, custom categories
  and the one-phone store.
- `src/judge`: the AI Judge (a local formula, no AI calls) and the Friend judge vote count.
- `src/net`: online rooms. The host phone holds the real game and sends each phone only
  what it may see. PeerJS sits behind a small `Transport` interface; tests use a fake.
- `src/ui`, `src/styles`, `index.html`, `public/`: the screens.
- `content/`: categories, scenarios and Imposter words.
