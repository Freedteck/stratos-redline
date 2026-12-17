---
sessionId: session-261215-203333-1xav
---

# Requirements

### Overview & Goals
Keep the current 75-second, three-stage race and make project documentation accurately describe its owner-selected speed curve. Preserve the recognizable race and cabinet UI; this follow-up changes documentation only.

### Scope
- In scope: update `README.md`, `AI_SHOWCASE.md`, `.junie/guidelines.md`, and this plan to describe the current 75-second duration, 25-second stage markers, eased speed curve, and time-dependent spawn intervals.
- Out of scope: changing gameplay, scoring, steering, vehicle handling, point-saving behavior, controls, or UI. Do not change the current spawn behavior as part of this documentation task.

### Duration Context
Junie's Arcade used three separate rounds lasting 50, 50, and 100 seconds. The Category 3 brief says a session should be quick, ideally under three minutes; this is guidance, not a hard limit. The current 75-second STRATOS run remains within that target. The owner later chose three 25-second stages for the current version.

### Acceptance Criteria
- Documentation consistently states a 75-second race with three 25-second stages and transitions at 25 and 50 seconds.
- Documentation describes one continuous eased curve, `480 + 740 * (elapsed / 75)^1.7`, from `480` to `1220`, not fixed stage speed bands.
- Any spawn-cadence description matches the source: intervals tighten from `1.55s` to `1.08s` during Stage 1, from `1.08s` to `1.0s` during Stage 2, then stay at `1.0s` during Stage 3.
- The plan and docs do not claim a `1.1s` warning floor; the current simulation test checks at least `0.85s` at maximum speed.
- No gameplay, UI, or control changes are made.

# Technical Design

### Current Implementation
The current implementation has a 75-second round divided into three 25-second stages. `src/highway.ts` computes speed with `480 + 740 * (elapsed / 75)^1.7`, clamped to the configured endpoints, and stage markers do not reset the curve. Spawn intervals tighten from `1.55s` to `1.08s` through Stage 1, from `1.08s` to `1.0s` through Stage 2, then remain at `1.0s`. `src/audio.ts` and `src/highwayRenderer.ts` use the configured speed endpoints; the maximum-speed warning test currently requires at least `0.85s` before front contact.

### Key Decisions
- Treat the current source as authoritative: the owner-selected duration is 75 seconds, stage markers are at 25 and 50 seconds, and speed follows one eased curve rather than stage-specific bands.
- Keep the source's time-dependent spawn intervals and existing fair-lane/collision behavior unchanged during this documentation update.
- Preserve the existing save-button reveal, `RACE AGAIN` keycap, keyboard/focus behavior, and offline asset requirements.

### Proposed Changes
Update the project documentation and this plan so they describe the current duration, curve, stage markers, spawn intervals, and maximum-speed warning test accurately. Do not edit gameplay code or alter the selected pacing.

### Files and Validation Touch Points
- `src/config.ts`, `src/highway.ts`, and `tests/highway.test.mjs`: source of truth for duration, curve, stage markers, spawn cadence, and warning threshold.
- `README.md`, `AI_SHOWCASE.md`, and `.junie/guidelines.md`: public and project documentation to synchronize.
- `.junie/plans/tune-opening-stage-pace.md`: keep the current implementation summary and this follow-up's status accurate.

# Testing

### Validation Approach
- Compare documentation against the source and tests for duration, stage markers, curve, spawn intervals, and warning threshold.
- Search for stale claims of a 90-second round, 30-second stages, fixed speed bands, or a `1.1s` warning floor.
- Review `git diff --check`; no test, typecheck, or build run is needed for text-only changes.

# Delivery Steps

### ✓ Step 1: Tune early-stage pace and speed feedback
The race follows a `360 → 680 → 980` speed ramp across three 30-second stages, for a 90-second total run, with engine sound and KM/H telemetry aligned to the configured range.

- Set `GAME_CONFIG.roundDurationSec` to 90 in `src/config.ts`; keep `src/highway.ts` stage boundaries derived from the total so transitions occur at 30 and 60 seconds.
- Set `GAME_CONFIG.baseSpeed` to 360 for Stage 1 and Stage 2 to 680, while keeping Stage 3 at `980`.
- Update the normalization in `src/audio.ts` and `src/highwayRenderer.ts` to use the configured speed endpoints.
- Extend `tests/highway.test.mjs` and `tests/audio.test.mjs` for duration, stage schedule, and speed endpoints; retain existing collision and safe-lane assertions, and validate the unchanged spawn intervals at the longer duration.

### ✓ Step 2: Match the RACE AGAIN keycap to the save action
The result screen presents `SPACE` as a compact raised keycap beside `RACE AGAIN`, consistent with the in-race `SAVE POINTS` button.

- Replace the bracketed shortcut in `index.html` with semantic `<kbd>` markup and use shared or aligned keycap styles in `src/cabinet.css`.
- Preserve `RACE AGAIN` as the dominant label and keep the shortcut hint responsive without introducing layout shift.
- Add or update assertions in `tests/highway-game.test.mjs`; verify the existing action and focus-isolated keyboard handling remain unchanged.

### ✓ Step 3: Synchronize stage documentation and verify the combined update
Project documentation and regression checks describe the 90-second race, revised pace, and keyboard affordances consistently.

- Update the duration, stage boundaries, and speed schedule in `README.md`, `AI_SHOWCASE.md`, and `.junie/guidelines.md`.
- Keep documentation focused on the owner's preference and player feedback while preserving offline booth reliability, fair waves, point-saving language, and no-ghost/no-duel scope.
- Run `npm test`, `npm run typecheck`, and `npm run build`; check desktop and mobile layouts for the two keycap buttons.

### ✓ Step 4: Add a continuous speed ramp within each stage
Speed rises with elapsed time through all three stages, joining smoothly at the 30- and 60-second transitions while retaining the 90-second race and `980` final ceiling.

- Replace fixed stage speeds in `src/highway.ts` with a deterministic elapsed-time ramp using stage endpoints `360`, `520`, `740`, and `980`.
- Keep world travel, engine response, speed telemetry, stage boundaries, and spawn cadence coherent; validate hazard reaction time and existing safe-lane fairness.
- Add ramp and boundary-continuity assertions, then update `README.md`, `AI_SHOWCASE.md`, and `.junie/guidelines.md` to describe the actual behavior.
- Run `npm test`, `npm run typecheck`, and `npm run build`.

### ✓ Step 5: Raise the pace in response to player feedback
The race feels too slow even with a continuous ramp, so raise the schedule to `480 → 700 → 960 → 1220` without adding a new mode or changing the 90-second three-stage structure.

- Increase the configured endpoints and stage bands to the faster schedule while keeping world movement, audio, and KM/H feedback tied to the same speed.
- Keep engine response and KM/H telemetry aligned with the actual speed; validate hazard reaction time and preserve safe-lane, collision, and near-miss fairness.
- Update speed tests and any documentation that states the previous endpoints.
- Run `npm test`, `npm run typecheck`, and `npm run build`.

### ✓ Step 6: Synchronize documentation with the current pace implementation
The owner has since revised the game to a 75-second run with an eased continuous speed curve. Update affected project documentation to match the current source without changing gameplay.

- Confirm the duration, stage boundaries, speed curve, spawn behavior, and fairness threshold in the current implementation.
- Update only the documentation claims that are now stale.
- Check the documentation diff for consistency; no gameplay checks are required for text-only changes.