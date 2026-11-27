# ARUNIKA SKIES — Nusantara Flight

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/ukkas234/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/ukkas234/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A complete 3D flight game in the browser: fly the prop plane **Arunika One** over a
procedural Indonesian archipelago at **golden hour** — nine islands, a smoking
volcano, a dense hillside city with lit windows, a striped lighthouse with a
rotating beam, a fishing village and harbour, pine forests, a storm cell with
lightning, and a final landing on Runway 09, Pulau Arunika. Chase or cockpit
camera, live HUD (airspeed, altitude, heading, fuel, damage, artificial
horizon, minimap, off-screen target arrow), stall and fuel decisions,
hard-landing damage, wingtip vapour trails, and synthesised engine/wind/thunder
audio. 100% original code and art; Three.js vendored under `game/vendor/`.

## The sortie — seven phases, medals per phase

1. **RING RUN** — 6 golden rings over the islands (+100 each)
2. **ISLAND HOP** — 3 beacons: Pulau Ombak, Senja, Hijau (+150 each)
3. **STORM RUN** — 4 gates through the storm cell, turbulence + lightning (+120 each)
4. **CANYON RUN** — 4 LOW gates threading the strait between Pulau Arunika and Pulau Karang (+130 each); the green **refuel ring** on the racing line restores +25% fuel
5. **SUPPLY DROP** — drop a crate on the marked zone on Pulau Hijau, SPACE to drop (up to +300 by accuracy)
6. **VOLCANO SURVEY** — 3 gates around the crater of Pulau Api (+150 each)
7. **LANDING** — put her down on Runway 09. Time + fuel bonuses apply.

Every phase is timed for a gold / silver / bronze medal and tops the fuel up
+15%. Finish all seven to complete the sortie; your best score is kept on the
menu. **Progression:** the menu's contract board lists all seven contracts with
their rewards and your best medal per contract, and medals earn points toward
your pilot rank — Cadet → Pilot → Senior Pilot → Wing Commander → Master Pilot
(21 points). Medals and best score persist in localStorage. Prefer to just
fly? **FREE FLIGHT** explores the archipelago with no missions and no fuel burn.

Keep speed above 35 kt on approach and flare gently — a hard touchdown costs
25% damage, and terrain at speed ends the sortie.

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
| SPACE | Drop the supply crate (Supply Drop phase) / brake on ground |
| C | Camera: chase / cockpit |
| P | Pause · R reset · M mute |

Mouse drag orbits the chase camera. On a slow machine the game turns its
shadows off automatically to hold the frame rate.

## Layout

- `game/index.html` — page, HUD DOM, cockpit dashboard
- `game/css/style.css` — HUD + menu styling
- `game/js/terrain.js` — procedural islands, volcano, sea, runway, rings, clouds, village, forest
- `game/js/aircraft.js` — plane model + arcade flight physics + trails + strobes
- `game/js/missions.js` — sortie logic, medals, scoring
- `game/js/audio.js` — synthesised WebAudio (engine, wind, chimes, thunder)
- `game/js/hud.js` — instruments: compass, horizon, minimap, gauges, target arrow
- `game/js/main.js` — scene, cameras, input, game loop, storm FX
- `game/vendor/three.min.js` — vendored Three.js (library, not our source)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`, writes `dossier.json`
- `screenshots/` — 4 real renders of the game (cover first)

## Screenshots

`?shot=cover` (volcano survey), `?shot=cockpit` (ring run, cockpit),
`?shot=runway` (short final), `?shot=city` (low over Kota Arunika at golden hour).

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

<sub>Entered on [make.fun](https://make.fun/?ref=za0t0bxj&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
