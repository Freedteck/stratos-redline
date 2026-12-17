# STRATOS REDLINE

**Ride the Redline · Save Points Before Wipeout. A zero-dependency 2.5D three-lane arcade booth racer built for the Cloud9 × JetBrains "Sky's the Limit" Hackathon (`Category 3: Event Mini Game`).**

- **Play Live (Player Cabinet):** https://stratos-redline.vercel.app/
- **Live Arena Monitor (Second Screen):** https://stratos-redline.vercel.app/?board=1
- **AI Workflow Case Study:** [`AI_SHOWCASE.md`](./AI_SHOWCASE.md)

Each 75-second run is a live nerve test between **greed and discipline**: choose the **`GT SUPERCAR`** or **`APEX SUPERBIKE`**, collect Nitro Cores and **Near-Miss (`CLOSE +points`)** bonuses to build an **`8x` multiplier**, then press **`SAVE POINTS`** to move **`POINTS AT RISK`** into **`SAVED POINTS`**. A Roadblock Wipeout or the **`0.0s`** finish can erase points that have not been saved.

---

## Why It Works on a Live Cloud9 × JetBrains Event Floor

- **Attract Screen and Vehicle Choice**: The start screen runs a deterministic AI driver on the 2.5D highway, with rumble curbs, overhead gantries, a `STRATOS REDLINE` marquee, and an F1-style five-light start sequence. Choose the **`GT SUPERCAR`** (armored `49px` chassis, `-35%` EMP drain) or **`APEX SUPERBIKE`** (leaning `34px` motorcycle, `+25%` Near-Miss bonus, `-50%` EMP drain) from the launch dock while the attract race is running.
- **True Motorsport Cockpit HUD**: Skewed corner telemetry plates show the stage, race time, saved points, points at risk, multiplier, live `BEAT #N` target, and a digital `KM/H` speedometer with RPM, boost, and gear indicators.
- **Dual-Screen Live Arena Broadcast, No Wi-Fi Needed**: Open the game on the player station and `?board=1` in a second window on the overhead TV. The monitor shows the Top-3 podium, `#4–#12` challengers, today's fastest driver, and recent runs. During a race, it shows the current driver, vehicle, stage, points at risk, saved points, and time remaining. It returns to the standings after the run. Both screens sync through `localStorage` and work offline.
- **Frictionless Multi-Visitor Kiosk Handoff**:
  - Auto-generates unique callsigns (`RACER-01`, `RACER-02`, …) with optional `1–12` character custom Driver Callsigns before or after a run.
  - **`RACE AGAIN`** with a compact desktop `SPACE` keycap lets the same driver run an instant rematch; **`NEW RACER`** (or the automatic `25s` inactivity timer) resets cleanly to `attract` with the next callsign ready.
  - Staff-safe two-click **`Reset Board`** (`Confirm Reset?`) clears test runs and resets numbering cleanly back to `RACER-01`.
- **Collectible End-of-Run Card (`800×420` PNG + Native Share)**: Renders a rarity-tiered (`ROOKIE` / `CIRCUIT` / `APEX` / `OVERDRIVE`) motorsport Collector Card (`stratos-redline-card.png`) with deterministic cyber-racer helmet avatar, **`GT SUPERCAR` / `APEX SUPERBIKE`** class badge & silhouette watermark, run archetype, local `JetBrains × Cloud9` event lockup, and stable edition code (`RUN #042`). Supports `navigator.share` with automatic PNG download + clipboard caption fallback.
- **100% Offline Audio & Bundled Assets**: Real `CC0 1.0 Public Domain` `.ogg` soundtrack loops, vehicle-tuned revving engine loop, and start-gantry SFX (`public/audio/` + `CREDITS.md`) paired with crisp low-pass filtered Web Audio road SFX routed through a shared `DynamicsCompressorNode` (`6:1` ratio) with `"CLICK FOR SOUND"` unlock status, locally bundled SIL OFL `.woff2` fonts (`Russo One`, `Barlow Condensed`, `JetBrains Mono`), and local `public/logos/` SVGs.

---

## Controls (Desktop & Mobile Touch)

| Action | Desktop (Keyboard / Mouse) | Mobile / Touch (`<= 768px`) |
| :--- | :--- | :--- |
| **Start Race** | `Space`, `Enter`, or click **START RACE** | Tap **START RACE** |
| **Select Vehicle** | Click **`GT CAR`** or **`SUPERBIKE`** in launch dock | Tap **`GT CAR`** or **`SUPERBIKE`** |
| **Steer Lanes** | `A` / `D`, `←` / `→`, or click Left / Center / Right lane | Tap lanes or swipe |
| **Save Points** | `Space`, `Shift`, `E`, `Right-Click`, or **SAVE POINTS** | Tap prominent **`SAVE POINTS`** button |
| **Mute / Unmute Audio** | Top-bar speaker toggle | Top-bar speaker toggle |

*(All gameplay keyboard shortcuts are automatically suppressed while typing in Racer ID inputs.)*

---

## 3 Escalating Stages (`75.0s` Total)

Speed follows one continuous eased curve, `480 + 740 × (elapsed / 75)^1.7`, from `480` at the start to `1220` at the finish. It rises more gently early and more quickly later, with no speed jump at the stage markers. The 75-second run remains within Category 3's guidance of ideally under three minutes.

1. **`0–25s` · STAGE 1: STRATOS RUSH**: speed rises from `480` to about `594` (about `180–220 KM/H` before streak bonus), with twin core lines (`100` pts base) and introductory EMP Strip splits.
2. **`25–50s` · STAGE 2: SHIFT & WEAVE**: speed rises from about `594` to `851` (about `220–311 KM/H` before streak bonus), with `2`-lane Chicane Gates and Double EMP walls with `150`-pt Nitro Cores threaded through the safe lane.
3. **`50–75s` · STAGE 3: FINAL OVERDRIVE**: speed rises from about `851` to the `1220` max (about `311–440 KM/H` before streak bonus), with Overdrive Gauntlets (`225`-pt cores), Near-Miss graze opportunities, and a final-eight-second checkered-flag save alarm before the `0.0s` flag.

---

## Quick Start & Booth Setup

### Prerequisites
- **Node.js** `>= 22.6` (tested on Node `24.x` LTS; uses native `--experimental-strip-types` for sub-second TypeScript tests)
- **npm** `>= 10`

### Install & Run
```bash
npm install
npm run dev
```

### Run Automated Tests & Production Build
```bash
npm test          # Runs full Node test suite across simulation, hitboxes, audio, card export & booth sync
npm run typecheck # Strict tsc --noEmit verification
npm run build     # Outputs offline-ready static bundle in dist/
npm run preview   # Serves production build locally for booth kiosk testing
```

### Setting Up Dual-Monitor Booth Mode (No Wi-Fi Required)
1. Launch `npm run preview` (or open your deployed static URL once while online).
2. Open the main game URL (e.g. `http://localhost:4173/`) full-screen (`F11`) on the **Player Kiosk Monitor**.
3. Click **`BOOTH MONITOR ↗`** in the top header (or open `http://localhost:4173/?board=1` in a second window of the **same browser profile**) and drag it full-screen onto the **Overhead Spectator Display**.
4. Before doors open, click **`Reset Board`** twice within 2 seconds to clear warm-up runs and reset visitor callsigns to `RACER-01`.

---

## JetBrains Tooling & AI Workflow

Built in **IntelliJ IDEA** using **Junie** for iterative gameplay prototyping, perspective hitbox math, procedural Web Audio synthesis, adversarial booth auditing, and automated regression testing.
- Read the full build & human-in-the-loop engineering story in [`AI_SHOWCASE.md`](./AI_SHOWCASE.md).
- Project-level agent architecture & invariants live in [`.junie/guidelines.md`](./.junie/guidelines.md).

---

## License & Attribution

Released under the [MIT License](./LICENSE).
- Bundled `Russo One`, `Barlow Condensed`, and `JetBrains Mono` fonts are licensed under the SIL Open Font License 1.1 (`public/fonts/*-LICENSE.txt`).
- Bundled audio tracks, engine loop, and SFX in `public/audio/` are `CC0 1.0 Public Domain` (see [`public/audio/CREDITS.md`](./public/audio/CREDITS.md)).
- JetBrains and Cloud9 logos (`public/logos/`) are trademarks of their respective owners, included solely for the official Cloud9 × JetBrains "Sky's the Limit" Hackathon event presentation.
