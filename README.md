# Mahjong Hand Coach (Hong Kong rules)

Upload a photo of your Hong Kong mahjong hand, answer three questions (points minimum, round wind, seat wind), and get a ranked list of winning hands to aim for, with the tiles you still need and the tiles to discard.

Scoring follows *How to Play Hong Kong Mahjong* (The Mahj, 2nd edition): base scoring p.10 and special hands p.11-12.

## How it works

- `public/` is a static site (no build step).
  - `engine.js` holds the tile model, the scoring rules and the hand search. For each target (mixed, one suit with honors, all one suit, all pung, all chow, dragon and wind hands, seven pairs, thirteen orphans, nine gates, all honors, all ones and nines) it finds the closest complete hand to your tiles, then scores it.
  - `app.js` is the page: settings, photo upload, tile editor and results.
- `netlify/edge-functions/read-tiles.js` sends the photo to Claude (vision) and returns tile codes. It is an Edge Function because a vision call can run past the 10 second limit of normal Netlify Functions.

Points are shown two ways: **pts** assumes you win on a discard with no extras; **up to** adds self draw and concealed hand where they can apply (and All Concealed Pung for an all-pung hand).

## Setup

1. Deploy the repo to Netlify (publish directory `public`, no build command).
2. In Netlify, add the environment variable `ANTHROPIC_API_KEY` (a Claude API key from the Claude Console). Without it, photo reading is off but you can still enter tiles by hand.

## Tests

```
npm test
```

## Rule choices still open

- Minor Winds stacks with All Pung (the guide lists no exclusion).
- Seven Pairs needs seven different pairs (four of a kind does not count as two pairs).
- Nine Gates' 14th tile can be any 1-9 of the suit.
- "Concealed hand" is only counted in the "up to" score, since a discard win may reveal the last set.
