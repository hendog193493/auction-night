# Auction Night: spec

A free web party game that plays like the iPhone app DraftParty. No paywall, ads, accounts,
tracking or app store. Copy how it plays, never its name, art, screen text, category lists
or word lists. Static site on GitHub Pages, no server, no API keys. PWA, installable on
iPhone; local modes work offline. iPhone Safari first, desktop second.
Node 22, TypeScript, Vite, Vitest, PeerJS.

## Setup choices (picked before the game starts)
Judge first (AI Judge or Friend judge, two equal buttons), then mode, category, budget,
roster size and skips. The judge cannot change after the draft starts.

## Draft rules
- 2 drafters. Budget $20 (adjustable). Roster 5 (adjustable 3-5). 1 skip each (adjustable).
- A random item is revealed. The opening bidder alternates each item. Drafters take turns:
  raise by $1 or more, or pass. After a bid, a pass sells the item to the high bidder.
- If the opener passes, the other may bid. If both pass with no bid, the item is discarded.
- Skip: before any bid, discard the revealed item.
- You may spend all your money. At $0 you cannot bid.
- While one drafter is broke and the other has money and an empty spot, each revealed item
  is offered to the funded drafter for $1. If they pass, it goes free to the broke drafter,
  who may use an unused skip to reject it. If the broke roster is full, it is discarded.
- Once the funded drafter's roster is full, or both are broke, a broke drafter gets random
  remaining items free until full. They may use an unused skip to reject one. If both are
  broke, they alternate.
- When one roster is full and the other still has money, the other fills the remaining
  spots with random items at $1 each (free once at $0), and may use unused skips.
- If the item pool runs out, the draft ends with rosters as they are.
- Showdown shows both rosters, then the chosen judge decides.

## Modes
- Standard.
- Blind Draft: category name hidden until the showdown; items are still shown.
- Build the Best ____: a scenario with its own scoring weights.
- Imposter (3+ players, one phone or online): everyone gets a secret word except one, who
  gets a hint (hint can be off). Two rounds of describing, then vote. The imposter wins if
  not voted out; a tied vote counts as not voted out. No judge setting.
- Custom: players type a category and items, saved on device, shareable by link.

## Online rooms
- Host gets a 4-digit code and QR. Others join with a display name. Host is source of truth.
- 2 drafters; everyone else is audience.
- Host settings: turn timer (20s; timeout = pass; where passing is not allowed, a free or
  forced $1 item is taken), vote length (30s), budget, roster size,
  skips, judge, remove player.
- Rejoin with the same code restores your seat. Clear message if the host leaves.
- Secrets (imposter word, hidden category) only reach devices allowed to see them.

## Friend judge
Pass-and-play: tap the winner. Online: the audience votes; with no audience, the two
drafters vote. A tie is declared a tie. Never fall back to AI Judge.

## AI Judge (label it "AI Judge"; it is a local formula, no AI calls)
- Item score = weighted sum of its 4 ratings. Build the Best uses the scenario's weights.
- Roster score =
    10 x (sum of item scores / roster size; empty spots count 0)
  + balance: 2 x max(0, average of the roster's best rating in each stat - 6), max 8
  - weak spot: 3 for each stat whose roster average is under 4, max 6
  + chemistry: 2 for each pair of items sharing a tag, max 6
  + 0.1 per unspent dollar, max 2
  + luck: seeded random -3 to +3 per drafter (same seed, same result)
- Higher wins. Tie: more money left, then seeded coin flip.
- Never show numbers, stats or weights. Show the winner and 2-3 original commentary lines
  from templates naming each side's best and weakest pick and matching the margin.
- Custom categories have no ratings: Friend judge only.

## Content format (content/)
- categories/<group>.json for groups sports, films, games, food, animation, fantasy,
  fast-food, trivia. Each file is an array of
  {"id","name","stats":[4 names],"weights":[4 numbers adding to 1],
   "items":[["Item name", r1, r2, r3, r4, ["tag"]]]}
  Ratings are whole numbers 1-10. 0-2 tags per item.
- scenarios.json: array of {"id","prompt","categoryId","weights":[4 numbers adding to 1]}
- imposter.json: array of {"word","hint"}
- Totals: 150 original categories with at least 24 items each, 12 scenarios, 200 imposter
  pairs. Prefer things that won't go stale.

## Design (it must not look AI-generated)
- World: a live auction. Paddles, lot cards, price tags, the gavel, a "sold" stamp.
- Colors: felt green #1F4D3A (main surface), white #FFFFFF, black #000000, paddle red
  #D7261E (player 1), cobalt #1F4FBF (player 2), tag yellow #F2C230 (money only).
- Type: Big Shoulders Display for lot names and prices, Libre Franklin for the rest,
  bundled locally.
- One memorable thing: bidding raises your paddle; winning a lot stamps it "Sold". Keep
  everything else quiet. Respect reduced motion.
- Avoid: gradients, identical rounded card grids, one radius and soft shadow on everything,
  emoji as icons, all-caps eyebrow labels, "A · B · C" strings, arrows on buttons, fade-in
  on every section, slogan headlines.
- Plain sentence-case copy. Buttons say what happens. Errors say what to do next.
- Large tap targets, readable contrast, visible focus, no sideways scrolling.

## Who owns what (never edit another terminal's files)
- A (branch main): package.json, configs, src/contracts, src/engine, src/judge, src/net,
  docs/, README, .github/.
- B (branch ui): src/ui, src/styles, src/main.ts, index.html, public/.
- C (branch ratings): content/.
