# ARUNIKA SKIES — Nusantara Flight

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/ukkas234/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/ukkas234/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A complete 3D flight game in the browser: fly the prop plane **Arunika One** over a
procedural Indonesian archipelago — six golden rings, three island beacons, and a
final landing on Runway 09, Pulau Arunika. Chase or cockpit camera, live HUD
(airspeed, altitude, heading, fuel, damage, artificial horizon, minimap),
stall and fuel decisions, hard-landing damage, and synthesised engine/wind audio.
100% original code and art; Three.js vendored under `game/vendor/`.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: every file the game loads lives under `game/`.

## Controls

| Key | Action |
| --- | --- |
| W / S | Throttle up / down |
| ↑ / ↓ | Pitch (climb / descend) |
| ← / → or A / D | Bank (turn) |
| Q / E | Rudder |
| Space | Brake |
| C | Camera: chase / cockpit |
| P | Pause · R reset · M mute |

## The sortie

1. **Ring Run** — fly through 6 golden rings (+100 each).
2. **Island Hop** — visit the beacons over Pulau Ombak, Pulau Senja, Pulau Hijau (+150 each).
3. **Landing** — put Arunika One down on Runway 09 and stop. Time + fuel bonuses apply.

Keep speed above 35 kt on approach and flare gently — a hard touchdown costs
25% damage, and terrain at speed ends the sortie.

## Layout

- `game/index.html` — page, HUD DOM, cockpit dashboard
- `game/css/style.css` — HUD + menu styling
- `game/js/terrain.js` — procedural islands, sea, runway, rings, clouds
- `game/js/aircraft.js` — plane model + arcade flight physics
- `game/js/missions.js` — sortie logic + scoring
- `game/js/audio.js` — synthesised WebAudio (engine, wind, chimes)
- `game/js/hud.js` — instruments: compass, horizon, minimap, gauges
- `game/js/main.js` — scene, cameras, input, game loop
- `game/vendor/three.min.js` — vendored Three.js (library, not our source)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`, writes `dossier.json`
- `screenshots/` — 4 real renders of the game (cover first)

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

<sub>Entered on [make.fun](https://make.fun/?ref=za0t0bxj&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
