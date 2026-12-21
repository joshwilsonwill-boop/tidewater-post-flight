# Tidewater Post

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/joshwilsonwill-boop/tidewater-post-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/joshwilsonwill-boop/tidewater-post-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**The mail does not deliver itself.**

Sun up over Harbour Town. Your red-and-cream seaplane is fuelled, the parcel is strapped in, and the gold rings are already hanging over the water. Thread them in order, drop the parcel over the village, mind the fuel and the hull, then bring her home to runway 36 and grease the landing.

### [Play it now](https://tidewater-post-flight.vercel.app)

![Harbour Town at dawn, downtown towers, clock tower, circular minimap and score HUD](screenshots/1-cover.jpg)

## Why it feels good

- **A living coast, not a backdrop.** Downtown towers with lit windows, a clock tower, asphalt streets with moving cars, plank docks, chimney smoke, palm-lined shores, foam lacing the beaches, and a sun-glitter path rolling across deep blue water.
- **Flight with consequences.** Lift balances at cruise, slow nose-high flight stalls, fuel burns with throttle, scraping terrain costs hull, and houses are solid. Every gauge is a decision.
- **Sound you can fly by.** A throttle-tracked engine with a three-blade prop pulse, wind that rises with airspeed, and a compressor keeping the whole mix clean. Pause actually silences it.
- **HUD that stays out of the way.** Circular rotating minimap with your blip, rings and runway, compass ribbon, cash-style score with combo, and a location title card as you cross the coast.

![Threading the gold rings over the archipelago](screenshots/2-rings.jpg)

## How to play

Open the [live build](https://tidewater-post-flight.vercel.app), or open `game/index.html` in desktop Chrome. No build step, no network requests, no libraries, no image or audio assets. Every island, tower, car, cloud and gauge is drawn procedurally on canvas, and every sound is synthesized with WebAudio.

1. Fly through the gold ring next. Dead-centre hits score more, consecutive rings build a combo multiplier.
2. Green rings are fuel rings. Thread one to top up the tank.
3. Press Space over the marked village drop zone to drop a parcel under parachute for bonus points.
4. After the last ring, fly the approach. Keep the glide diamond in its bracket, line up on runway 36, and land.
5. Touchdown is graded Smooth, Firm, Hard or Crash. The sortie is scored S to F. Chase the S.

![Final approach to runway 36, glide diamond in the bracket](screenshots/3-runway.jpg)

## Three sorties, three moods

1. **Dawn Delivery** - 8 rings, gentle air, full tank. Learn the coast.
2. **Crosswind Post** - 11 tighter rings in a gusting crosswind, lower fuel. Earn it.
3. **Lantern Run** - 10 lit rings at dusk, glowing village windows, car headlights, and a sweeping lighthouse beam. The pretty one.

![Poster title screen over the live town](screenshots/4-title.jpg)

## Controls

| Input | Action |
| --- | --- |
| Arrows / WASD | Pitch and bank |
| Shift / Ctrl | Throttle up / down |
| Mouse hold-drag | Steer |
| Space | Drop parcel |
| 1 / 2 / 3 | Choose sortie |
| Enter | Fly / fly again |
| P / R / M | Pause / restart / mute |

## Under the hood

Plain canvas 2D, deterministic seeded world, zero dependencies.

- `game/index.html` - shell and canvas, inline CSS only
- `game/src/config.js` - sorties, palettes, constants
- `game/src/world.js` - seeded archipelago, town grid, streets, cars, trees, rings, runway
- `game/src/flight.js` - flight model, lift, stall, collisions, scoring, landing judgement
- `game/src/render.js` - sky, sea, islands, town, plane, particles, cinematic grade
- `game/src/hud.js` - minimap, compass, score, location cards, title screen
- `game/src/input.js` - keyboard and mouse
- `game/src/audio.js` - procedural WebAudio engine, prop, wind and stingers
- `game/src/shots.js` - deterministic screenshot scenes (`?shot=1..4`)
- `game/src/main.js` - state machine, camera smoothing, frame loop
- `main.ts` - copies `game/` and `screenshots/` to the output and writes `dossier.json`
- `screenshots/` - four real renders of the game, cover first
- `shots.json` - the screenshot list with its `?shot=` queries

Run the hand-in program with `MAKEFUN_OUTPUT_DIR=out-test node main.ts` (Node 22).

<sub>Entered on [make.fun](https://make.fun/?ref=d5a50dzy&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
