# SKYLINE CLUTCH — Junie Project Guidelines

## Mission & Category Constraints
`SKYLINE CLUTCH` is a zero-dependency 2.5D three-lane arcade highway booth game built for **Cloud9 × JetBrains: Sky's the Limit (Category 3: Event Mini Game)**.

Every change must preserve four non-negotiable booth constraints:
1. **100% Offline Booth Reliability**: Zero external CDN imports, zero external audio/image URLs, and locally bundled `.woff2` fonts (`public/fonts/`). The game and `?board=1` live leaderboard monitor must run cleanly with Wi-Fi unplugged.
2. **Original IP Only**: All vehicles, stadium backdrops, racer helmet avatars, Collector Cards, and Web Audio soundtracks are procedurally rendered/synthesized in code. Never introduce Riot Games IP or unlicensed third-party assets.
3. **Instant Pick-Up-and-Play Kiosk Handoff**:
   - State machine: `attract` -> `countdown` (`3..2..1..GO!`) -> `playing` (`75s` across 3 stages) -> `gameover` (`25s` idle auto-return to `attract`).
   - `PLAY AGAIN` replays under the active driver's callsign; `NEW RACER` (and `Restart Run` outside active gameplay) returns to `attract` and allocates a fresh `RACER-##` callsign so the next visitor never inherits the previous player's name.
   - Keyboard shortcuts (`Space`, `Shift`, `E`, `A`, `D`, Arrow keys) must remain completely isolated whenever focus is inside an `<input>` or `<button>`.
4. **Fair Perspective Hitboxes & Winnable Waves**:
   - `src/highwayGeometry.ts` is the single source of truth for perspective projection (`projectCar`, `projectEntity`). `src/highway.ts` swept binary-search collision and `src/highwayRenderer.ts` visuals must stay 1:1 aligned across both 16:9 desktop (`960×540`) and tall mobile portrait canvases.
   - Every highway wave in `spawnWave()` must leave at least one hazard-free lane so runs are never decided by an unavoidable wall.

## Module Map
- `src/config.ts` — Core round duration (`75s`) and speed ceiling (`320` -> `950`).
- `src/highwayGeometry.ts` — Shared 2.5D perspective road projection and front-bumper-to-chassis bounds.
- `src/highway.ts` — Deterministic `1/60s` fixed-step simulation, 3-stage multi-lane wave formations, Near-Miss (`CLOSE +points`) graze detection, Drain (`-40%`) & Wipeout (`0`) resolution, and manual Cash-Out banking.
- `src/highwayRenderer.ts` — Canvas stadium skyline, perspective 3-lane asphalt, sculpted rear-3/4 sports car, twin streak boost flames, contact bursts, HUD strip, stage callouts, and final-8s Finish-Line Cash-Out alarm.
- `src/audio.ts` & `src/audioToggle.ts` — Dual-bus procedural Web Audio API synthesizer (atmospheric menu loop + stage-ramping driving bass/arp + SFX) routed through a shared `DynamicsCompressorNode`.
- `src/leaderboard.ts` & `src/boothMonitor.ts` — `localStorage` Top 8 (`skyline_clutch_leaderboard_v1`) + live daily feed (`skyline_clutch_daily_runs_v1`) powering real-time `?board=1` dual-monitor booth displays via `storage` events and `1s` polling.
- `src/racerAvatar.ts`, `src/archetype.ts`, `src/clutchCard.ts` — Deterministic SVG/Canvas cyber-racer helmets, run archetypes, and `800×420` rarity-tiered Collector Card PNG export + `navigator.share` social sharing.
- `src/highwayGame.ts` & `src/main.ts` — Booth state machine, pointer/touch/keyboard input routing, and DOM controller.

## Verification Commands
Always run all three checks before concluding any code change:
- `npm test` — Runs the Node `--experimental-strip-types` automated test suite across simulation, hitboxes, near-misses, audio routing, leaderboard/monitor sync, avatars, Collector Card export, and kiosk state transitions.
- `npm run typecheck` — Strict TypeScript verification (`tsc --noEmit`).
- `npm run build` — Production Vite bundle verification into `dist/`.
