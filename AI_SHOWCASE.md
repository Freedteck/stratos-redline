# AI-Powered Workflow Story: Building STRATOS REDLINE with IntelliJ IDEA & Junie

> **Submission Case Study — Bonus Award: Best AI-Powered Workflow Story**  
> **IDE & Agent Stack**: JetBrains **IntelliJ IDEA** + **Junie** Autonomous Coding Agent + Node.js Native Type-Stripping Test Runner + Headless Chrome DevTools Inspection

---

## 1. Starting From Gameplay Feel, Not Scaffolding

Live esports booth games succeed or fail in the first ten seconds: players walking past a Cloud9 × JetBrains booth need an immediately readable mechanic that makes friends standing behind them shout *"Bank it now!"*

Instead of starting with heavy 3D libraries or UI frameworks, we used **Junie** inside **IntelliJ IDEA** to prototype the core **greed-vs-cash-out loop** as a minimal 1D prototype first (`GAME_CONFIG` + fair overlap forgiveness + round telemetry). Once the risk-reward math felt tense—stacking unbanked points up to an `8x` streak multiplier while knowing a single mistake wipes the stack—we directed Junie to pivot the entire presentation into a **zero-dependency 2.5D three-lane perspective highway racer** (`src/highway.ts`, `src/highwayGeometry.ts`, `src/highwayRenderer.ts`).

---

## 2. Human-in-the-Loop Creative Pushback (Where Human Judgment Led the Agent)

Treating Junie as an engineering partner rather than a one-shot prompt generator meant pushing back aggressively whenever an iteration looked like "AI dashboard UI" instead of an arcade racing cabinet:

1. **Killing "Dashboard Boxes" for Broadcast Racing Craft**  
   Early UI passes wrapped every HUD stat, leaderboard list, and stage banner in dark rectangular cards and rendered canvas readouts in generic `ui-monospace`. Through iterative visual critiques—and a competitive audit that prompted locking in the distinct **`STRATOS REDLINE`** brand to eliminate title collisions—we built a desktop-first arcade cabinet with a live 60fps attract demo-bot, F1 5-light start gantry, skewed motorsport cockpit HUD (`KM/H`, RPM/Boost tachometer, target chaser), alternating arcade rumble curbs, overhead gantries, and locally bundled `Russo One` + `Barlow Condensed` + `JetBrains Mono` typography.
2. **Fixing Rear-Edge Hitbox Lag & Multi-Vehicle Fairness With Shared Perspective Math**  
   In an early 2.5D highway build, pickups and hazards triggered near the car's rear axle because collision checks compared center depth scalars rather than rendered screen geometry. We tasked Junie with extracting a shared projection module (`src/highwayGeometry.ts`) and implementing **16-sample + 12-step binary-searched swept bounding-box detection** from the vehicle's front nose (`-50px`) across smooth lane transitions—later extending the exact same single source of truth (`VEHICLE_SPECS`) to balance **`GT SUPERCAR`** (`49px` armored chassis, `-35%` EMP drain) against **`APEX SUPERBIKE`** (`34px` leaning rear-3/4 racing motorcycle with treaded rear tire, twin LED tail blades, clip-on handlebars/mirrors, and avatar-tinted rider helmet, `+25%` Near-Miss bonus, `-50%` EMP drain).
3. **Hybrid CC0 + Low-Pass Filtered Web Audio With Dynamics Compression**  
   External CDN audio risks venue Wi-Fi dropouts and YouTube Content ID strikes. We bundled `5` verified `CC0 1.0 Public Domain` `.ogg` files (`public/audio/`)—menu & race loops, a vehicle-pitched revving engine loop (`0.90x–1.45x` car / `1.02x–1.52x` bike) routed through a warm low-pass `BiquadFilterNode`, and start-gantry cues—and replaced harsh `2.2–2.4 kHz` collision clips with clean low-pass filtered Web Audio synthesis, all leveled through a shared `DynamicsCompressorNode` (`-14 dB` threshold, `6:1` ratio) with a `"CLICK FOR SOUND"` unlock cue.

---

## 3. Adversarial Booth Self-Audit Before Shipping

Rather than stopping once the happy path worked, we prompted Junie in **read-only audit mode** to Tear Down our own repo against real convention-floor conditions (no venue Wi-Fi, back-to-back strangers walking up mid-countdown, OS font differences, and first-time player psychology).

That adversarial audit caught four subtle booth-killers before a single judge touched the build:
- **Seeded Pace-Setter Lockout & Capacity on `?board=1`**: Pre-seeded all-time scores previously prevented lower first-try human runs from appearing under *"Today's Fastest Driver"* on the overhead monitor. We split persistence into `stratos_redline_leaderboard_v1` (Top 8 in-game, expanded to **Top 12** `#1–#3` podium + `#4–#12` challengers on `?board=1`) + `stratos_redline_daily_runs_v1` (live session feed) so **every real human run updates `?board=1` immediately**.
- **Visitor Identity Bleed**: If Player A walked away during the `25s` gameover summary and Player B hit replay, Player B inherited Player A's callsign. Adding a dedicated `NEW RACER` handoff button and resetting `Restart Run` outside active play guarantees clean `RACER-##` rotation.
- **Late-Stage Wave Density & Near-Miss Juice**: Stages 2 and 3 originally spawned single-lane entities. Refactoring `spawnWave()` into guaranteed-winnable 2-hazard roadblocks with threaded Energy Core gaps—paired with a **`CLOSE +points` Near-Miss graze bonus**—transformed late-game weaving.
- **Checkered-Flag Clarity**: Losing unbanked points at `0.0s` surprised first-time drivers, so we added an unmistakable final-`8s` visual/audio **`BANK NOW!`** alarm and pulsing urgent **`BANK TO VAULT`** button state.

---

## 4. Deterministic Test & Browser Verification Loop

Every iteration with Junie closed with fast, deterministic verification:
- **Zero-Transpile TypeScript Unit & Integration Tests (`npm test`)**: Using Node's `--experimental-strip-types` runner and module resolution hooks across 8 test suites (`tests/*.test.mjs`), Junie validated swept collision timing, multi-lane wave navigability, Web Audio compressor graphs, `navigator.share` cancellation/clipboard fallbacks, deterministic SVG/Canvas helmet avatars, and `?board=1` real-time storage sync in under 1 second.
- **Headless Viewport & Layout Audits**: Using Chrome DevTools CLI automation at desktop (`1440×900`) and mobile portrait (`375×812`) resolutions, we verified zero horizontal overflow, aligned CSS Grid leaderboard columns, 44px+ touch targets, and `prefers-reduced-motion` compliance.
