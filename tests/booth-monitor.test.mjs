import assert from "node:assert/strict";
import test from "node:test";

const { mountBoothMonitor } = await import("../src/boothMonitor.ts");
const { DAILY_RUNS_STORAGE_KEY, LEADERBOARD_STORAGE_KEY } = await import("../src/leaderboard.ts");

function makeElement(tagName = "div") {
    return {
        tagName,
        hidden: false,
        className: "",
        textContent: "",
        dataset: {},
        children: [],
        append(...children) { this.children.push(...children); },
        replaceChildren(...children) { this.children = children; this.replaceCount = (this.replaceCount ?? 0) + 1; },
    };
}

function createMonitorFixture(initialEntries) {
    const values = new Map([[LEADERBOARD_STORAGE_KEY, JSON.stringify(initialEntries)]]);
    const originalStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        value: {
            getItem: (key) => values.get(key) ?? null,
            setItem: (key, value) => values.set(key, value),
        },
    });

    const ids = ["boothMonitor", "dailyLeaderAvatar", "dailyLeaderTag", "dailyLeaderScore", "dailyLeaderStreak", "dailyLeaderLabel", "boothBoardList", "boothBoardStatus"];
    const elements = Object.fromEntries(ids.map((id) => [id, makeElement(id === "boothBoardList" ? "ol" : "div")]));
    const documentRef = {
        getElementById: (id) => elements[id] ?? null,
        createElement: (tagName) => makeElement(tagName),
    };
    const listeners = {};
    let intervalCallback;
    let clearedInterval = false;
    const windowRef = {
        addEventListener(type, listener) { listeners[type] = listener; },
        removeEventListener(type, listener) {
            if (listeners[type] === listener) delete listeners[type];
        },
        setInterval(callback, delay) {
            assert.equal(delay, 1000);
            intervalCallback = callback;
            return 7;
        },
        clearInterval(id) {
            assert.equal(id, 7);
            clearedInterval = true;
        },
    };

    return {
        documentRef,
        elements,
        listeners,
        values,
        windowRef,
        get intervalCallback() { return intervalCallback; },
        get clearedInterval() { return clearedInterval; },
        restoreStorage() {
            if (originalStorage === undefined) delete globalThis.localStorage;
            else Object.defineProperty(globalThis, "localStorage", { configurable: true, value: originalStorage });
        },
    };
}

test("booth monitor renders top twelve and highlights the highest score from today", () => {
    const now = Date.now();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const entries = Array.from({ length: 14 }, (_, index) => ({
        id: `run-${index}`,
        tag: `P${String(index).padStart(3, "0")}`,
        score: 2000 - index * 100,
        maxStreak: 8 + index,
        createdAt: index === 0 ? yesterday.getTime() : now,
    }));
    const fixture = createMonitorFixture(entries);
    try {
        const dispose = mountBoothMonitor(fixture.documentRef, fixture.windowRef);
        assert.equal(fixture.elements.boothMonitor.hidden, false);
        assert.equal(fixture.elements.dailyLeaderTag.textContent, "P001");
        assert.match(fixture.elements.dailyLeaderAvatar.src, /^data:image\/svg\+xml,/);
        assert.equal(fixture.elements.dailyLeaderScore.textContent, "1900");
        assert.equal(fixture.elements.dailyLeaderStreak.textContent, "9x STREAK");
        assert.equal(fixture.elements.boothBoardList.children.length, 12);
        assert.equal(fixture.elements.boothBoardList.children[0].className, "monitor-row is-top-run");
        assert.equal(fixture.elements.boothBoardList.children[1].className, "monitor-row is-daily-leader");
        assert.equal(fixture.elements.boothBoardList.children[0].children[0].textContent, "#1");
        assert.match(fixture.elements.boothBoardList.children[0].children[1].children[0].src, /^data:image\/svg\+xml,/);
        assert.equal(fixture.elements.boothBoardList.children.at(-1).dataset.entryId, "run-11");
        assert.equal(fixture.elements.boothBoardList.children.at(-1).children[0].textContent, "#12");
        assert.match(fixture.elements.boothBoardStatus.textContent, /LOCAL LIVE BOARD · UPDATED/);
        dispose();
        assert.equal(fixture.clearedInterval, true);
        assert.equal(fixture.listeners.storage, undefined);
        assert.equal(fixture.listeners.focus, undefined);
    } finally {
        fixture.restoreStorage();
    }
});

test("booth monitor refreshes immediately on storage events and by its offline poll", () => {
    const fixture = createMonitorFixture([]);
    try {
        const dispose = mountBoothMonitor(fixture.documentRef, fixture.windowRef);
        assert.equal(fixture.elements.boothBoardList.children[0].className, "monitor-empty");

        const urgentEntry = { id: "live-run", tag: "FAST", score: 8200, maxStreak: 21, createdAt: Date.now() };
        fixture.values.set(LEADERBOARD_STORAGE_KEY, JSON.stringify([urgentEntry]));
        fixture.listeners.storage({ key: "unrelated-key" });
        assert.equal(fixture.elements.boothBoardList.children[0].dataset.entryId, undefined);
        fixture.listeners.storage({ key: LEADERBOARD_STORAGE_KEY });
        assert.equal(fixture.elements.dailyLeaderTag.textContent, "FAST");
        assert.match(fixture.elements.dailyLeaderAvatar.src, /^data:image\/svg\+xml,/);
        assert.equal(fixture.elements.boothBoardList.children[0].dataset.entryId, "live-run");

        const polledEntry = { id: "poll-run", tag: "POLL", score: 9000, maxStreak: 25, createdAt: Date.now() };
        fixture.values.set(LEADERBOARD_STORAGE_KEY, JSON.stringify([polledEntry, urgentEntry]));
        fixture.intervalCallback();
        assert.equal(fixture.elements.dailyLeaderTag.textContent, "POLL");
        assert.equal(fixture.elements.boothBoardList.children[0].dataset.entryId, "poll-run");

        fixture.values.set(LEADERBOARD_STORAGE_KEY, JSON.stringify([urgentEntry]));
        fixture.listeners.focus();
        assert.equal(fixture.elements.dailyLeaderTag.textContent, "FAST");
        dispose();
    } finally {
        fixture.restoreStorage();
    }
});

test("crowns today's fastest real driver from daily runs even when seeded top-eight scores are higher", () => {
    const now = Date.now();
    const seeded = Array.from({ length: 8 }, (_, index) => ({
        id: `seed-bot-${index}`,
        tag: `BOT${index}`,
        score: 2400 - index * 200,
        maxStreak: 8,
        createdAt: now,
    }));
    const fixture = createMonitorFixture(seeded);
    try {
        const dispose = mountBoothMonitor(fixture.documentRef, fixture.windowRef);
        assert.equal(fixture.elements.dailyLeaderTag.textContent, "—");
        assert.equal(fixture.elements.dailyLeaderStreak.textContent, "NO RUNS LOGGED TODAY");

        const firstHuman = { id: "human-1", tag: "RACER-01", score: 60, maxStreak: 2, createdAt: now };
        fixture.values.set(DAILY_RUNS_STORAGE_KEY, JSON.stringify([firstHuman]));
        fixture.listeners.storage({ key: DAILY_RUNS_STORAGE_KEY });
        assert.equal(fixture.elements.dailyLeaderTag.textContent, "RACER-01");
        assert.equal(fixture.elements.dailyLeaderScore.textContent, "60");
        assert.equal(fixture.elements.dailyLeaderLabel.textContent, "TODAY'S FASTEST DRIVER");
        dispose();
    } finally {
        fixture.restoreStorage();
    }
});