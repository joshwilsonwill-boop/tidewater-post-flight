# Tidewater Post

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/joshwilsonwill-boop/tidewater-post-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/joshwilsonwill-boop/tidewater-post-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

A chase-view arcade flight game in plain canvas 2D. Dawn over a turquoise archipelago, you fly a small red-and-cream mail seaplane with floats, delivering parcels island to island. Thread the numbered rings in order, drop a parcel over the harbour village, watch the fuel and the hull, then bring her home to runway 36 and grease the landing.

## How to play

Open `game/index.html` in desktop Chrome. No build step, no network requests, no libraries: every island, house, palm, sailboat and gauge is drawn procedurally, and every sound is synthesized with WebAudio.

- Fly through the gold ring next. Dead-centre hits score more, and consecutive rings build a combo multiplier.
- Green rings are fuel rings: threading one tops up the tank.
- Press Space over the marked village drop zone to drop a parcel under a parachute for bonus points.
- Fuel burns with throttle, hull pays for scraping terrain or water, and a slow nose-high plane stalls. All three are decisions, not decoration.
- After the last ring, fly the approach: keep the glide diamond in its bracket, line up on runway 36, and land. The touchdown is graded Smooth, Firm, Hard or Crash, then the sortie is scored S to F.

## Sorties

1. **Dawn Delivery** - 8 rings, gentle air, full tank.
2. **Crosswind Post** - 11 tighter rings in a gusting crosswind, lower fuel.
3. **Lantern Run** - 10 lit rings at dusk, lit village windows and a sweeping lighthouse beam.

## Controls

- Arrows / WASD: pitch and bank
- Shift / Ctrl: throttle up / down
- Mouse hold-drag: steer
- Space: drop parcel
- 1 / 2 / 3: choose sortie
- P: pause, R: restart, M: mute, Enter: fly / fly again

## Layout

- `game/index.html` - shell and canvas, inline CSS only
- `game/src/config.js` - sorties, palettes, constants
- `game/src/world.js` - seeded archipelago, rings, village, runway, boats
- `game/src/flight.js` - flight model, scoring, stall, landing judgement
- `game/src/render.js` - scene renderer: sky, sea, islands, rings, plane
- `game/src/hud.js` - gauges, compass, minimap, screens
- `game/src/input.js` - keyboard and mouse
- `game/src/audio.js` - procedural WebAudio
- `game/src/shots.js` - deterministic screenshot scenes (`?shot=1..4`)
- `game/src/main.js` - state machine and frame loop
- `main.ts` - copies `game/` and `screenshots/` to the output and writes `dossier.json`
- `screenshots/` - four real renders of the game, cover first
- `shots.json` - the screenshot list with its `?shot=` queries

Run the hand-in program with `MAKEFUN_OUTPUT_DIR=out-test node main.ts` (Node 22).

<sub>Entered on [make.fun](https://make.fun/?ref=d5a50dzy&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
