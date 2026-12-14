# SKYLINE CLUTCH

**High-stakes 2.5D three-lane arcade booth racer built for the Cloud9 × JetBrains "Sky's the Limit" Hackathon (`Category 3: Event Mini Game`).**

Every 75-second run is a live nerve test between **greed and discipline**: thread high-speed highway chicanes to stack mint Energy Cores and **Near-Miss (`CLOSE +points`)** graze bonuses up to an **`8x` multiplier**, or hit **`CASH OUT`** to lock your unbanked stack into your score before an amber **Drain (`-40%`)**, a red **Wipeout (`0`)**, or the **`0.0s` Checkered Flag** wipes everything on the table.

---

## Why It Works on a Live Cloud9 × JetBrains Event Floor

- **10-Second Crowd Readability**: Spectators standing behind the kiosk immediately grasp the `AT-RISK` vs `BANKED` tension and shout *"Cash out now!!"* during Stage 3 (`FINAL OVERDRIVE`).
- **Dual-Screen Live Booth Leaderboard (`?board=1`) — Zero Wi-Fi Needed**: Open the game on the player station and open `?board=1` in a second window dragged to an overhead HDMI TV. Powered by `localStorage` `storage` events + `1s` offline polling across both Top 8 (`skyline_clutch_leaderboard_v1`) and Today's Live Runs (`skyline_clutch_daily_runs_v1`), **every real human run updates Today's Fastest Driver and the Booth Top 8 instantaneously** with zero internet dependency.
- **Frictionless Multi-Visitor Kiosk Handoff**:
  - Auto-generates unique callsigns (`RACER-01`, `RACER-02`, …) with optional `1–12` character custom Racer IDs before or after a run.
  - **`PLAY AGAIN`** lets the same driver run an instant rematch; **`NEW RACER`** (or the automatic `25s` inactivity timer) resets cleanly to `attract` with the next callsign ready.
  - Staff-safe two-click **`Reset Board`** (`Confirm Reset?`) clears test runs and resets numbering cleanly back to `RACER-01`.
- **Collectible End-of-Run Clutch Card (`800×420` PNG + Native Share)**: Procedurally renders a rarity-tiered (`ROOKIE` / `CIRCUIT` / `APEX` / `OVERDRIVE`) trophy card with a deterministic cyber-racer helmet avatar, run archetype (`ICE-COLD CLOSER`, `GREED OVERLORD`, `CALCULATED BANKER`, `HIGH-VOLTAGE RISKER`, `STAGE ROOKIE`), and stable edition code (`RUN #042`). Supports mobile/desktop `navigator.share` with automatic PNG download + clipboard caption fallback.
- **100% Original IP & Offline-Bundled Assets**: Procedurally drawn Canvas/SVG race car & stadium world, dual-bus `Web Audio API` synth music + SFX routed through a `DynamicsCompressorNode`, and locally bundled SIL Open Font License `.woff2` typography (`Barlow Condensed` + `JetBrains Mono`). Zero external engines, zero network calls, zero copyright risk.

---

## Controls (Desktop & Mobile Touch)

| Action | Desktop (Keyboard / Mouse) | Mobile / Touch (`<= 768px`) |
| :--- | :--- | :--- |
| **Start Run** | `Space`, `Enter`, or click **START RUN** | Tap **START RUN** |
| **Steer Lanes** | `A` / `D`, `←` / `→`, or click Left / Center / Right lane | Tap **`◀ LEFT`** / **`RIGHT ▶`**, tap lane, or swipe |
| **Cash Out (Bank Stack)** | `Space`, `Shift`, `E`, `Right-Click`, or **CASH OUT** button | Tap prominent **`CASH OUT`** button |
| **Mute / Unmute Audio** | Top-bar speaker toggle | Top-bar speaker toggle |

*(All gameplay keyboard shortcuts are automatically suppressed while typing in Racer ID inputs.)*

---

## 3 Escalating Stages (`75.0s` Total)

1. **`0–25s` · STAGE 1: SKYLINE RUSH** — `320` base speed, twin core lines (`100` pts base), introductory Drain splits.
2. **`25–50s` · STAGE 2: SHIFT & WEAVE** — `620` speed, `2`-lane Chicane Gates & Double Drain walls with `150`-pt Energy Cores threaded through the safe lane.
3. **`50–75s` · STAGE 3: FINAL OVERDRIVE** — `950` max speed, Overdrive Gauntlets (`225`-pt cores), Near-Miss graze opportunities, and an urgent final-`8s` **`CASH OUT NOW!`** alarm before the `0.0s` flag.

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

## License

Released under the [MIT License](./LICENSE). Bundled `Barlow Condensed` and `JetBrains Mono` fonts are licensed under the SIL Open Font License 1.1 (`public/fonts/*-LICENSE.txt`).
