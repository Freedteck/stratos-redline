import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
});

const {
    allocateBoothCallsign,
    clearLeaderboard,
    DAILY_RUNS_STORAGE_KEY,
    getDailyRuns,
    getLeaderboard,
    LEADERBOARD_STORAGE_KEY,
    RACER_COUNTER_STORAGE_KEY,
    recordScore,
    sanitizeRacerName,
    updateScoreTag,
} = await import("../src/leaderboard.ts");
const STORAGE_KEY = LEADERBOARD_STORAGE_KEY;

function withStorage(t, storage) {
    const originalStorage = globalThis.localStorage;
    globalThis.localStorage = storage;
    t.after(() => {
        if (originalStorage === undefined) {
            delete globalThis.localStorage;
        } else {
            globalThis.localStorage = originalStorage;
        }
    });
}

function createStorage(initialValue = null) {
    const values = new Map();
    if (initialValue !== null) {
        values.set(STORAGE_KEY, initialValue);
    }
    return {
        values,
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
    };
}

test("records sanitized tags and persists only the top eight scores", (t) => {
    const storage = createStorage("[]");
    withStorage(t, storage);

    const sanitized = recordScore(120, 4, "a-b!9");
    assert.equal(sanitized.tag, "A-B9");
    assert.match(recordScore(80, 2).tag, /^RACER-\d+$/);
    assert.match(recordScore(90, 3, "@@@").tag, /^RACER-\d+$/);

    for (let score = 1; score <= 12; score++) {
        recordScore(score, score % 4, `p${score}`);
    }

    const entries = getLeaderboard();
    assert.equal(entries.length, 8);
    assert.deepEqual(entries.map(({ score }) => score), [120, 90, 80, 12, 11, 10, 9, 8]);
    const monitorEntries = getLeaderboard(12);
    assert.equal(monitorEntries.length, 12);
    assert.deepEqual(monitorEntries.map(({ score }) => score), [120, 90, 80, 12, 11, 10, 9, 8, 7, 6, 5, 4]);
    assert.equal(JSON.parse(storage.values.get(STORAGE_KEY)).length, 12);
    assert.ok(monitorEntries.every(({ tag }) => /^[A-Z0-9_-]{1,12}$/.test(tag)));
});

test("seeds a varied first-visit board and allocates persistent unique booth callsigns", (t) => {
    const storage = createStorage();
    withStorage(t, storage);

    const seeded = getLeaderboard();
    assert.equal(seeded.length, 8);
    assert.equal(new Set(seeded.map(({ tag }) => tag)).size, 8);
    assert.ok(seeded.some(({ tag }) => tag.includes("-")));
    assert.notEqual(seeded[0].tag, seeded.at(-1).tag);

    const first = allocateBoothCallsign();
    const second = allocateBoothCallsign();
    assert.match(first, /^RACER-\d{2,}$/);
    assert.notEqual(first, second);
    assert.equal(sanitizeRacerName("stratos_redline-25-long"), "STRATOS_REDL");

    clearLeaderboard();
    assert.deepEqual(getLeaderboard(), []);
});

test("updates an existing result identity without inserting a second run", (t) => {
    const storage = createStorage("[]");
    withStorage(t, storage);

    const entry = recordScore(900, 7, "RACER-01");
    const updated = updateScoreTag(entry.id, "nova-5");
    assert.equal(updated?.id, entry.id);
    assert.equal(updated?.tag, "NOVA-5");
    assert.equal(getLeaderboard().length, 1);
    assert.equal(updateScoreTag(entry.id, "!!!"), null);
});

test("sorts equal scores by streak and ignores malformed stored entries", (t) => {
    const storage = createStorage(JSON.stringify([
        { id: "low-streak", tag: "LOW", score: 100, maxStreak: 2, createdAt: 1 },
        { id: "high-streak", tag: "HI", score: 100, maxStreak: 4, createdAt: 2 },
        { id: "bad-score", tag: "BAD", score: "100", maxStreak: 9, createdAt: 3 },
        null,
    ]));
    withStorage(t, storage);

    assert.deepEqual(getLeaderboard().map(({ id }) => id), ["high-streak", "low-streak"]);
});

test("returns an empty board for invalid JSON and clears the persisted board", (t) => {
    const storage = createStorage("not-json");
    withStorage(t, storage);

    assert.deepEqual(getLeaderboard(), []);
    recordScore(5, 1, "A");
    clearLeaderboard();
    assert.deepEqual(getLeaderboard(), []);
    assert.equal(storage.values.get(STORAGE_KEY), "[]");
});

test("surfaces storage write failures instead of reporting a successful save", (t) => {
    withStorage(t, {
        getItem: () => null,
        setItem: () => {
            throw new Error("quota exceeded");
        },
    });

    assert.throws(() => recordScore(10, 1), /quota exceeded/);
    assert.throws(() => clearLeaderboard(), /quota exceeded/);
});

test("tracks daily live runs below top-eight cutoffs and resets callsigns to RACER-01 on clear", (t) => {
    const storage = createStorage();
    withStorage(t, storage);

    getLeaderboard();
    allocateBoothCallsign();
    allocateBoothCallsign();

    const beginner = recordScore(40, 1, "ROOKIE1");
    assert.equal(getLeaderboard().some(({ id }) => id === beginner.id), false);
    assert.equal(getDailyRuns().some(({ id, tag }) => id === beginner.id && tag === "ROOKIE1"), true);

    const renamed = updateScoreTag(beginner.id, "APEX1");
    assert.equal(renamed?.tag, "APEX1");
    assert.equal(getDailyRuns().some(({ id, tag }) => id === beginner.id && tag === "APEX1"), true);

    clearLeaderboard();
    assert.deepEqual(getDailyRuns(), []);
    assert.equal(allocateBoothCallsign(), "RACER-01");
});

test("migrates legacy localStorage keys once into stratos_redline_* without losing saved runs", (t) => {
    const now = Date.now();
    const storage = createStorage();
    storage.values.set("skyline_clutch_leaderboard_v1", JSON.stringify([
        { id: "legacy-1", tag: "LEGACY", score: 1750, maxStreak: 9, createdAt: now },
    ]));
    storage.values.set("skyline_clutch_daily_runs_v1", JSON.stringify([
        { id: "legacy-1", tag: "LEGACY", score: 1750, maxStreak: 9, createdAt: now },
    ]));
    storage.values.set("skyline_clutch_racer_counter_v1", "7");
    withStorage(t, storage);

    const migratedBoard = getLeaderboard();
    assert.equal(migratedBoard.length, 1);
    assert.equal(migratedBoard[0].tag, "LEGACY");
    assert.ok(storage.values.get(LEADERBOARD_STORAGE_KEY));

    const migratedDaily = getDailyRuns(new Date(now));
    assert.equal(migratedDaily.length, 1);
    assert.equal(migratedDaily[0].id, "legacy-1");
    assert.ok(storage.values.get(DAILY_RUNS_STORAGE_KEY));

    const nextCallsign = allocateBoothCallsign();
    assert.equal(nextCallsign, "RACER-08");
    assert.equal(storage.values.get(RACER_COUNTER_STORAGE_KEY), "8");
});