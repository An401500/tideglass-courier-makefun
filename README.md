# Tideglass Courier

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/An401500/tideglass-courier-makefun/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/An401500/tideglass-courier-makefun/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

An island mail flight in the browser. Pilot a coral-and-cream seaplane
over a teal archipelago, thread the gold lighthouse rings in order, then
put the floats down and splash into the lantern-buoy lane. Three
missions: Morning Post (six rings over the home lagoon), Reef Runner
(low buoy gates, gusty wind) and Lantern Return (dusk delivery,
lantern-lit splashdown).

## Play

Serve `game/` with any static server, or from this repo:

```sh
node serve.ts        # http://localhost:8080
```

No build step, no network requests, no assets: every pixel and sound is
generated in code (canvas 2D + WebAudio).

## Controls

- Arrow keys / WASD — bank, climb, dive
- Shift / Ctrl — throttle up / down
- Mouse hold — steer toward the pointer
- F — flaps · G — floats · Space — boost (burns fuel)
- 1 / 2 / 3 — mission · P — pause · R — restart · M — mute

Speed, altitude and heading are always on the HUD: a compass tape with a
bearing bug up top, speed and altitude tapes at the sides, a brass
gauge cluster (airspeed, altimeter, throttle, fuel, vertical speed)
below, plus a chart minimap and a target arrow. Stall, low fuel,
floats-up and too-fast-for-the-water warnings included.

## Layout

- `game/index.html` — page shell
- `game/src/config.js` — missions, palette, world building, shared state
- `game/src/render.js` — sky, ocean, islands, rings, lane, the seaplane
- `game/src/hud.js` — compass, tapes, gauges, minimap, title/end screens
- `game/src/audio.js` — procedural engine, wind and chimes
- `game/src/main.js` — flight model, input, mission logic
- `main.ts` — make.fun hand-in (copies `game/` + `screenshots/`, writes dossier)

Built for the make.fun "Make the best flight game" bounty
(best-flight-game-20261220-1200). MIT licensed.
