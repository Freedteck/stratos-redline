# STRATOS REDLINE: Junie Project Guidelines

## Mission & Category Constraints
`STRATOS REDLINE` is a zero-dependency 2.5D three-lane arcade highway booth game built for **Cloud9 × JetBrains: Sky's the Limit (Category 3: Event Mini Game)**.

Every change must preserve four non-negotiable booth constraints:
1. **100% Offline Booth Reliability**: Zero external CDN imports, zero external audio/image URLs, locally bundled `.woff2` fonts (`public/fonts/`), local sponsor SVGs (`public/logos/`), and local CC0 `.ogg` audio (`public/audio/`). The game and `?board=1` live arena monitor must run cleanly with Wi-Fi unplugged.
2. **Original IP Only**: All vehicles (`GT SUPERCAR` & `APEX SUPERBIKE`), stadium backdrops, racer helmet avatars, Collector Cards, and procedural SFX are rendered/synthesized in code alongside CC0 1.0 audio loops and official Cloud9 × JetBrains event lockups. Never introduce Riot Games IP or unlicensed third-party assets.
3. **Instant Pick-Up-and-Play Kiosk Handoff**:
   - State machine: `attract` (live 60fps AI autopilot + zero-friction `GT CAR` / `SUPERBIKE` toggle) -> `countdown` (F1 5-light gantry `3..2..1..GO!`) -> `playing` (`75s` across three 25-second stages) -> `gameover` (`25s` idle auto-return to `attract`).
   - `RACE AGAIN` with a `SPACE` keycap replays under the active driver's callsign; `NEW RACER` (and `Restart` outside active gameplay) returns to `attract` and allocates a fresh `RACER-##` callsign so the next visitor never inherits the previous player's name.
   - Keyboard shortcuts (`Space`, `Shift`, `E`, `A`, `D`, Arrow keys) must remain completely isolated whenever focus is inside an `<input>` or `<button>`.
4. **Fair Perspective Hitboxes & Winnable Waves**:
   - `src/highwayGeometry.ts` is the single source of truth for perspective projection (`projectCar`, `projectEntity`, `VEHICLE_SPECS`). `src/highway.ts` swept binary-search collision and `src/highwayRenderer.ts` visuals must stay 1:1 aligned for both `GT SUPERCAR` (`halfWidth = 49px`) and `APEX SUPERBIKE` (`halfWidth = 34px`) across desktop (`960×540`) and mobile canvases.
   - Every highway wave in `spawnWave()` must leave at least one hazard-free lane and enforce consecutive safe-lane fairness (`0 <-> 2` jump guard) so runs are never decided by an unavoidable wall.

## Module Map
- `src/config.ts`: Core round duration (`75s`) and speed endpoints (`480` to `1220`); `src/highway.ts` uses the continuous eased curve `480 + 740 * (elapsed / 75)^1.7`, with stage markers at 25 and 50 seconds and no speed reset at transitions.
- `src/highwayGeometry.ts`: Shared 2.5D perspective road projection, `VEHICLE_SPECS` (`GT SUPERCAR` vs. `APEX SUPERBIKE`), and front-bumper-to-chassis bounds.
- `src/highway.ts`: Deterministic `1/60s` fixed-step simulation, attract AI autopilot, three-stage multi-lane wave formations with spawn intervals tightening from `1.55s` to `1.08s` in Stage 1 and from `1.08s` to `1.0s` in Stage 2, then holding at `1.0s` in Stage 3; vehicle-tuned steering and EMP drain (`-35%` car, `-50%` bike), Near-Miss (`+25%` bike bonus), Wipeout (`0`), and the manual `SAVE POINTS` action.
- `src/highwayRenderer.ts`: Canvas stadium skyline, alternating rumble curbs, overhead light gantries, sculpted rear-3/4 `GT SUPERCAR` and leaning `APEX SUPERBIKE` (treaded rear tire, twin LED tail blades, clip-on handlebars and mirrors, avatar-tinted MotoGP rider helmet), skewed motorsport cockpit HUD (`KM/H`, RPM/Boost arc, Gear, Target Chaser), stage callouts, and final-eight-second Finish-Line alarm.
- `src/audio.ts` and `src/audioToggle.ts`: Hybrid CC0 `.ogg` assets (`bgm-menu`, `bgm-race`, vehicle-pitched `engine-loop`, countdown and launch; five active assets), plus low-pass-filtered Web Audio road SFX routed through a shared `DynamicsCompressorNode` (`6:1` ratio) and the `"CLICK FOR SOUND"` unlock indicator (`StratosAudio`).
- `src/leaderboard.ts` and `src/boothMonitor.ts`: `localStorage` Top 12 (`stratos_redline_leaderboard_v1`; Top 8 in-game and Top 12 on `?board=1`) plus the live daily feed (`stratos_redline_daily_runs_v1`), synced offline through `storage` events and one-second polling, with a one-time migration from legacy keys.
- `src/racerAvatar.ts`, `src/archetype.ts`, and `src/collectorCard.ts`: Deterministic SVG/Canvas cyber-racer helmets, run archetypes, and `800×420` rarity-tiered Collector Card PNG export (`stratos-redline-card.png`) with vehicle class badge and watermark, local sponsor logos, and `navigator.share` support.
- `src/highwayGame.ts` (`StratosRedlineGame`), `src/main.ts`, `src/cabinet.css`, and `index.html`: Booth state machine, live attract autopilot, pointer/touch/keyboard input routing, and desktop-first arcade cabinet UI.

## Verification Commands
Always run all three checks before concluding any code change:
- `npm test`: Runs the Node `--experimental-strip-types` test suite across simulation, vehicle hitboxes, near-misses, audio routing, leaderboard and monitor sync, avatars, Collector Card export, and kiosk state transitions.
- `npm run typecheck`: Strict TypeScript verification (`tsc --noEmit`).
- `npm run build`: Production Vite bundle verification into `dist/`.
