# STRATOS REDLINE

**Ride the Redline · Bank Before Wipeout — a zero-dependency 2.5D three-lane arcade booth racer built for the Cloud9 × JetBrains "Sky's the Limit" Hackathon (`Category 3: Event Mini Game`).**

- **Play Live (Player Cabinet):** https://stratos-redline.vercel.app/
- **Live Arena Monitor (Second Screen):** https://stratos-redline.vercel.app/?board=1
- **AI Workflow Case Study:** [`AI_SHOWCASE.md`](./AI_SHOWCASE.md)

Every 75-second run is a live nerve test between **greed and discipline**: pick your machine (**`GT SUPERCAR`** or **`APEX SUPERBIKE`**), thread high-speed highway chicanes to stack mint Nitro Cores and **Near-Miss (`CLOSE +points`)** graze bonuses up to an **`8x` multiplier**, or hit **`BANK TO VAULT`** to lock your unbanked stack into your Vault Score before an amber **EMP Strip (`-35%` Car / `-50%` Bike)**, a crimson **Roadblock Wipeout (`0`)**, or the **`0.0s` Checkered Flag** wipes everything on the table.

---

## Why It Works on a Live Cloud9 × JetBrains Event Floor

- **Live 60fps Arcade Attract Cabinet & Zero-Friction Vehicle Toggle**: The start screen runs a deterministic AI demo driver weaving through oncoming traffic on the live 2.5D highway with two-tone rumble curbs, overhead light gantries, and a bold `STRATOS REDLINE` marquee + `F1` 5-light start gantry (`3..2..1..GO!`). Switch between **`GT SUPERCAR`** (armored `49px` chassis, `-35%` EMP drain) and **`APEX SUPERBIKE`** (agile `34px` leaning rear-3/4 racing motorcycle with treaded rear tire, twin red LED tail blades, clip-on handlebars/mirrors, and avatar-tinted MotoGP rider helmet, `+25%` Near-Miss bonus, `-50%` EMP drain) right in the launch dock—live on the attract highway—with zero extra screens.
- **True Motorsport Cockpit HUD**: Skewed corner telemetry plates (`STAGE`, top-center arcade `TIME` clock, `VAULT SCORE` with live `BEAT #N` target chaser, `AT-RISK STACK` + `MULT` reactor, and a digital `KM/H` speedometer + curved RPM/Boost tachometer + Gear indicator).
- **Dual-Screen Live Arena Broadcast (`?board=1`) — Zero Wi-Fi Needed**: Open the game on the player station and open `?board=1` in a second window dragged to an overhead HDMI TV. Displays an elevated **Top-3 Podium**, **`#4–#12` challengers (Top 12)**, **Today's Fastest Driver**, and a live **Recent Runs** ticker—powered by `localStorage` `storage` events + `1s` offline polling across `stratos_redline_leaderboard_v1` (in-game screens show Top 8; `?board=1` shows Top 12) and Today's Live Runs (`stratos_redline_daily_runs_v1`).
- **Frictionless Multi-Visitor Kiosk Handoff**:
  - Auto-generates unique callsigns (`RACER-01`, `RACER-02`, …) with optional `1–12` character custom Driver Callsigns before or after a run.
  - **`RACE AGAIN [SPACE]`** lets the same driver run an instant rematch; **`NEW RACER`** (or the automatic `25s` inactivity timer) resets cleanly to `attract` with the next callsign ready.
  - Staff-safe two-click **`Reset Board`** (`Confirm Reset?`) clears test runs and resets numbering cleanly back to `RACER-01`.
- **Collectible End-of-Run Card (`800×420` PNG + Native Share)**: Renders a rarity-tiered (`ROOKIE` / `CIRCUIT` / `APEX` / `OVERDRIVE`) motorsport Collector Card (`stratos-redline-card.png`) with deterministic cyber-racer helmet avatar, **`GT SUPERCAR` / `APEX SUPERBIKE`** class badge & silhouette watermark, run archetype, local `JetBrains × Cloud9` event lockup, and stable edition code (`RUN #042`). Supports `navigator.share` with automatic PNG download + clipboard caption fallback.
- **100% Offline Audio & Bundled Assets**: Real `CC0 1.0 Public Domain` `.ogg` soundtrack loops, vehicle-tuned revving engine loop, and start-gantry SFX (`public/audio/` + `CREDITS.md`) paired with crisp low-pass filtered Web Audio road SFX routed through a shared `DynamicsCompressorNode` (`6:1` ratio) with `"CLICK FOR SOUND"` unlock status, locally bundled SIL OFL `.woff2` fonts (`Russo One`, `Barlow Condensed`, `JetBrains Mono`), and local `public/logos/` SVGs.

---

## Controls (Desktop & Mobile Touch)

| Action | Desktop (Keyboard / Mouse) | Mobile / Touch (`<= 768px`) |
| :--- | :--- | :--- |
| **Launch Run** | `Space`, `Enter`, or click **LAUNCH RUN** | Tap **LAUNCH RUN** |
| **Select Vehicle** | Click **`GT CAR`** or **`SUPERBIKE`** in launch dock | Tap **`GT CAR`** or **`SUPERBIKE`** |
| **Steer Lanes** | `A` / `D`, `←` / `→`, or click Left / Center / Right lane | Tap **`◀ LEFT`** / **`RIGHT ▶`**, tap lane, or swipe |
| **Bank to Vault** | `Space`, `Shift`, `E`, `Right-Click`, or **BANK TO VAULT** | Tap prominent **`BANK TO VAULT`** button |
| **Mute / Unmute Audio** | Top-bar speaker toggle | Top-bar speaker toggle |

*(All gameplay keyboard shortcuts are automatically suppressed while typing in Racer ID inputs.)*

---

## 3 Escalating Stages (`75.0s` Total)

1. **`0–25s` · STAGE 1: STRATOS RUSH** — `320` base speed (`160+ KM/H`), twin core lines (`100` pts base), introductory EMP Strip splits.
2. **`25–50s` · STAGE 2: SHIFT & WEAVE** — `620` speed (`260+ KM/H`), `2`-lane Chicane Gates & Double EMP walls with `150`-pt Nitro Cores threaded through the safe lane.
3. **`50–75s` · STAGE 3: FINAL OVERDRIVE** — `950` max speed (`380+ KM/H`), Overdrive Gauntlets (`225`-pt cores), Near-Miss graze opportunities, and an urgent final-`8s` checkered-flag **`BANK NOW!`** alarm before the `0.0s` flag.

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
