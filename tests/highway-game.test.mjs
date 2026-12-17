import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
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

const { StratosRedlineGame } = await import("../src/highwayGame.ts");
const { renderHighway } = await import("../src/highwayRenderer.ts");
const { CAR_DEPTH, worldDepthForScreenDepth } = await import("../src/highwayGeometry.ts");

function makeElement(value = "") {
    return {
        hidden: false,
        disabled: false,
        textContent: "",
        value,
        style: {},
        dataset: {},
        attributes: {},
        listeners: {},
        setAttribute(name, val) {
            this.attributes[name] = String(val);
        },
        addEventListener(type, listener) {
            this.listeners[type] ??= [];
            this.listeners[type].push(listener);
        },
        click() {
            for (const listener of this.listeners.click ?? []) listener({ target: this, preventDefault() {} });
        },
        append(...children) {
            this.children ??= [];
            this.children.push(...children);
        },
        remove() {},
    };
}

function createController() {
    const calls = [];
    const context = {
        clearRect: (...args) => calls.push(["clearRect", ...args]),
        fillRect: (...args) => calls.push(["fillRect", ...args]),
        fillText: (...args) => calls.push(["fillText", ...args, context.globalAlpha]),
        beginPath: () => calls.push(["beginPath"]),
        moveTo: (...args) => calls.push(["moveTo", ...args]),
        lineTo: (...args) => calls.push(["lineTo", ...args]),
        quadraticCurveTo: (...args) => calls.push(["quadraticCurveTo", ...args]),
        closePath: () => calls.push(["closePath"]),
        fill: () => calls.push(["fill"]),
        stroke: () => calls.push(["stroke"]),
        strokeRect: (...args) => calls.push(["strokeRect", ...args]),
        save: () => calls.push(["save"]),
        restore: () => calls.push(["restore"]),
        translate: (...args) => calls.push(["translate", ...args]),
        rotate: (...args) => calls.push(["rotate", ...args]),
        scale: (...args) => calls.push(["scale", ...args]),
        setTransform: (...args) => calls.push(["setTransform", ...args]),
        createLinearGradient: (...args) => {
            calls.push(["createLinearGradient", ...args]);
            return { addColorStop: (...stopArgs) => calls.push(["addColorStop", ...stopArgs]) };
        },
    };
    context.fillRect = (...args) => calls.push(["fillRect", ...args, context.fillStyle]);
    let sharedPayload = null;
    const documentRef = {
        body: { append() {} },
        defaultView: {
            File: class TestFile extends Blob {
                constructor(parts, name, options) { super(parts, options); this.name = name; }
            },
            navigator: {
                canShare: () => true,
                share: async (payload) => { sharedPayload = payload; },
            },
        },
        createElement(tag) {
            if (tag === "canvas") {
                return { width: 0, height: 0, getContext: () => context, toDataURL: () => "data:image/png;base64,Y2FyZA==" };
            }
            return makeElement();
        },
    };
    const list = makeElement();
    list.children = [];
    list.ownerDocument = { createElement: () => makeElement() };
    list.replaceChildren = (...children) => { list.children = children; };
    list.append = (child) => list.children.push(child);
    const ui = {
        overlay: makeElement(),
        attractView: makeElement(),
        countdownView: makeElement(),
        playingView: makeElement(),
        gameoverView: makeElement(),
        countdownLabel: makeElement(),
        leaderboardPanel: makeElement(),
        leaderboardList: list,
        leaderboardStatus: makeElement(),
        finalScore: makeElement(),
        unbankedLost: makeElement(),
        maxStreak: makeElement(),
        hits: makeElement(),
        chokes: makeElement(),
        cashOuts: makeElement(),
        accuracy: makeElement(),
        archetypeTitle: makeElement(),
        archetypeSubtitle: makeElement(),
        cardPreview: makeElement(),
        gameoverTimer: makeElement(),
        tagEntry: makeElement(),
        tagInput: makeElement(),
        startNameInput: makeElement(),
        startBtn: makeElement(),
        laneLeftBtn: makeElement(),
        laneRightBtn: makeElement(),
        saveScoreBtn: makeElement(),
        playAgainBtn: makeElement(),
        newRacerBtn: makeElement(),
        downloadCardBtn: makeElement(),
        shareCardBtn: makeElement(),
        shareStatus: makeElement(),
        resetBoardBtn: makeElement(),
        mobileBoardBtn: makeElement(),
        closeBoardBtn: makeElement(),
    };
    ui.tagInput.closest = () => true;
    ui.startNameInput.closest = () => true;
    ui.cardPreview.getContext = () => context;
    ui.cardPreview.width = 800;
    ui.cardPreview.height = 420;

    const canvas = {
        width: 960,
        height: 540,
        ownerDocument: documentRef,
        listeners: {},
        rect: { left: 100, top: 50, width: 480, height: 270 },
        getContext: () => context,
        getBoundingClientRect() { return this.rect; },
        addEventListener(type, listener) {
            this.listeners[type] ??= [];
            this.listeners[type].push(listener);
        },
    };
    const audioEvents = [];
    const audio = {
        startMenuMusic: () => audioEvents.push("menu-start"),
        updateMenuMusic: () => audioEvents.push("menu-update"),
        startMusic: (stage) => audioEvents.push(`music-start-${stage}`),
        updateMusic: (stage) => audioEvents.push(`music-stage-${stage}`),
        stopMusic: () => audioEvents.push("music-stop"),
        accentMusic: (event) => audioEvents.push(`accent-${event}`),
        playHit: () => audioEvents.push("hit"),
        playNearMiss: () => audioEvents.push("near-miss"),
        playFinishWarning: () => audioEvents.push("finish-warning"),
        playDrain: () => audioEvents.push("drain"),
        playChoke: () => audioEvents.push("wipeout"),
        playCashOut: () => audioEvents.push("cashOut"),
        playCountdown: (final) => audioEvents.push(final ? "go" : "countdown"),
    };
    const windowListeners = {};
    const originalWindow = globalThis.window;
    const windowRef = {
        devicePixelRatio: 1,
        innerWidth: 1280,
        innerHeight: 720,
        addEventListener(type, listener) {
            windowListeners[type] ??= [];
            windowListeners[type].push(listener);
        },
    };
    const originalStorage = globalThis.localStorage;
    const values = new Map();
    values.set("stratos_redline_leaderboard_v1", "[]");
    Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        value: {
            getItem: (key) => values.get(key) ?? null,
            setItem: (key, value) => values.set(key, value),
        },
    });
    globalThis.window = windowRef;
    const cashOutBtn = makeElement();
    let game;
    try {
        game = new StratosRedlineGame(canvas, cashOutBtn, audio, ui);
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
    }
    return {
        game,
        ui,
        cashOutBtn,
        canvas,
        context,
        calls,
        audioEvents,
        get sharedPayload() { return sharedPayload; },
        windowRef,
        windowListeners,
        values,
        activateWindow() { globalThis.window = windowRef; },
        restoreWindow() {
            if (originalWindow === undefined) delete globalThis.window;
            else globalThis.window = originalWindow;
        },
        restoreStorage() {
            if (originalStorage === undefined) delete globalThis.localStorage;
            else Object.defineProperty(globalThis, "localStorage", { configurable: true, value: originalStorage });
        },
    };
}

test("game-over actions keep replay and new-racer handoffs without a challenge duel", async () => {
    const markup = await readFile(new URL("../index.html", import.meta.url), "utf8");
    const resultActions = markup.match(/<div class="result-actions">([\s\S]*?)<\/div>/)?.[1];
    assert.ok(resultActions, "game-over result actions should be present");
    assert.match(resultActions, /id="playAgainBtn" type="button" aria-keyshortcuts="Space"/);
    assert.match(resultActions, /RACE AGAIN <kbd class="button-keycap" aria-hidden="true">SPACE<\/kbd>/);
    assert.doesNotMatch(resultActions, /\[SPACE\]/);
    assert.match(resultActions, /id="newRacerBtn"/);
    assert.doesNotMatch(resultActions, /challenge|ghost/i);
    assert.equal(typeof StratosRedlineGame.prototype.challengeRival, "undefined");
});

test("highway cockpit HUD renders telemetry, speedometer, and stage/multiplier accents", () => {
    const fixture = createController();
    try {
        const { game, context, calls } = fixture;
        game.state.stage = 1;
        game.state.streak = 0;
        renderHighway(context, game.state, 10, false, 540, 1, [], {
            targetChaser: { rank: 4, tag: "SL1CK", score: 1060 },
        });
        const stageOneFillStyles = calls.filter(([kind]) => kind === "fillRect").map((call) => call[5]);
        assert.ok(stageOneFillStyles.includes("#00aeef"));
        for (const label of ["STAGE 1 / 3", "STRATOS RUSH", "TIME", "SAVED POINTS", "POINTS AT RISK", "MULT", "KM/H", "GEAR", "BEAT #4"]) {
            assert.ok(calls.some(([kind, text]) => kind === "fillText" && text === label), `Expected HUD label ${label}`);
        }

        calls.length = 0;
        renderHighway(context, game.state, 10, true, 540, 1);
        for (const label of ["SAVED POINTS", "POINTS AT RISK"]) {
            assert.ok(calls.some(([kind, text]) => kind === "fillText" && text === label), `Expected compact HUD label ${label}`);
        }

        calls.length = 0;
        game.state.stage = 3;
        game.state.streak = 8;
        renderHighway(context, game.state, 12, false);
        const finalStageFillStyles = calls.filter(([kind]) => kind === "fillRect").map((call) => call[5]);
        assert.ok(finalStageFillStyles.includes("#ffbd55"));
        assert.ok(finalStageFillStyles.includes("#ff536d"));

        calls.length = 0;
        game.state.transitionRemaining = 2.4;
        game.state.transitionText = "STAGE 3: FINAL OVERDRIVE";
        renderHighway(context, game.state, 12, false);
        assert.ok(calls.some(([kind, text]) => kind === "fillText" && text === "STAGE 3: FINAL OVERDRIVE"));
        assert.ok(calls.some(([kind, x, y, width, height]) =>
            kind === "fillRect" && width === 460 && height === 2
        ));
        assert.ok(!calls.some(([kind]) => kind === "strokeRect"));
    } finally {
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});

test("point labels show the at-risk total moving into saved points", async () => {
    const markup = await readFile(new URL("../index.html", import.meta.url), "utf8");
    assert.match(markup, /id="cashOutBtn" type="button" disabled aria-keyshortcuts="Space">[\s\S]*class="cash-out-content"[\s\S]*SAVE POINTS[\s\S]*class="button-keycap" aria-hidden="true">SPACE/);
    assert.match(markup, /final-score-label">SAVED POINTS<\/span>/);
    assert.match(markup, /<span>SAVES<\/span>/);
    assert.match(markup, /<span>POINTS LOST<\/span>/);

    const fixture = createController();
    try {
        beginPlaying(fixture);
        fixture.game.state.totalScore = 220;
        fixture.game.state.pendingPoints = 75;
        fixture.game.syncUi();
        assert.equal(fixture.cashOutBtn.disabled, false);
        assert.equal(fixture.cashOutBtn.dataset.firstRisk, "true");

        fixture.cashOutBtn.listeners.animationend[0]({ animationName: "cashout-first-risk" });
        assert.equal(fixture.cashOutBtn.dataset.firstRisk, undefined);

        fixture.game.render(3.1);
        const riskText = fixture.calls.filter(([kind]) => kind === "fillText").map(([, text]) => text);
        assert.ok(riskText.includes("SAVED POINTS"));
        assert.ok(riskText.includes("POINTS AT RISK"));
        assert.ok(riskText.includes("220"));
        assert.ok(riskText.includes("75"));

        fixture.game.cashOut();
        assert.equal(fixture.game.state.totalScore, 295);
        assert.equal(fixture.game.state.pendingPoints, 0);
        assert.equal(fixture.cashOutBtn.disabled, true);
        fixture.game.state.pendingPoints = 25;
        fixture.game.syncUi();
        assert.equal(fixture.cashOutBtn.disabled, false);
        assert.equal(fixture.cashOutBtn.dataset.firstRisk, undefined);
        fixture.calls.length = 0;
        fixture.game.render(3.2);
        const savedText = fixture.calls.filter(([kind]) => kind === "fillText").map(([, text]) => text);
        assert.ok(savedText.includes("295"));
        assert.ok(savedText.includes("SAVED +75"));

        fixture.game.state.timeRemaining = 0;
        fixture.game.update(0.01, 3.3);
        assert.equal(fixture.game.phase, "gameover");
        fixture.game.playAgain();
        fixture.game.update(3, 6.31);
        fixture.game.state.pendingPoints = 50;
        fixture.game.syncUi();
        assert.equal(fixture.cashOutBtn.dataset.firstRisk, "true");
    } finally {
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});

test("save-point copy and touch controls match the cabinet", async () => {
    const [markup, readme, styles, audioCredits] = await Promise.all([
        readFile(new URL("../index.html", import.meta.url), "utf8"),
        readFile(new URL("../README.md", import.meta.url), "utf8"),
        readFile(new URL("../src/cabinet.css", import.meta.url), "utf8"),
        readFile(new URL("../public/audio/CREDITS.md", import.meta.url), "utf8"),
    ]);
    assert.match(markup, /RIDE THE REDLINE · SAVE POINTS BEFORE WIPEOUT/);
    assert.match(markup, /LIVE AUTOPILOT PREVIEW · 75s · 3 STAGES · SAVE POINTS BEFORE 0\.0s/);
    assert.match(markup, /saving points before a wipeout/i);
    assert.doesNotMatch(markup, /BANK BEFORE|BANK TO VAULT|greed-vs-vault/i);
    assert.match(audioCredits, /`Save Points` 3-note chord/);
    assert.doesNotMatch(audioCredits, /Bank to Vault/i);

    const steeringRow = readme.split("\n").find((line) => line.startsWith("| **Steer Lanes**"));
    assert.match(steeringRow ?? "", /\| Tap lanes or swipe \|$/);
    assert.doesNotMatch(steeringRow ?? "", /◀ LEFT|RIGHT ▶/);
    assert.match(styles, /@media \(pointer: coarse\), \(max-width: 768px\), \(orientation: portrait\)\s*\{\s*#cashOutBtn \.button-keycap\s*\{\s*display:\s*none;/);
});

test("first save prompt stays steady while the one-time button cue handles attention", () => {
    const fixture = createController();
    try {
        beginPlaying(fixture);
        fixture.game.state.pendingPoints = 50;
        fixture.game.state.cashOuts = 0;
        fixture.game.state.streak = 0;

        const promptAlphaAt = (nowSec) => {
            fixture.calls.length = 0;
            renderHighway(fixture.context, fixture.game.state, nowSec, false);
            const prompt = fixture.calls.findLast(([kind, text]) =>
                kind === "fillText" && text === "PRESS SPACE TO SAVE POINTS"
            );
            return prompt?.at(-1);
        };

        assert.equal(promptAlphaAt(3), 1);
        assert.equal(promptAlphaAt(3.2), 1);
    } finally {
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});

test("STRATOS REDLINE cabinet markup, styles, offline assets, and arena monitor stay intact", async () => {
    const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
    const css = await readFile(new URL("../src/cabinet.css", import.meta.url), "utf8");
    assert.match(html, /<title>STRATOS REDLINE<\/title>/);
    assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg" \/>/);
    assert.match(html, /<link rel="stylesheet" href="\/src\/cabinet\.css" \/>/);
    assert.match(html, /src="\/logos\/jetbrains\.svg" alt="JetBrains"/);
    assert.match(html, /src="\/logos\/cloud9\.svg" alt="Cloud9"/);
    assert.match(html, /class="marquee-title">STRATOS REDLINE<\/h1>/);
    assert.match(html, /id="startNameInput" type="text" maxlength="12"/);
    assert.match(html, /id="startBtn" type="button"/);
    assert.match(html, /id="countdownView" data-lights="1"/);
    assert.match(html, /class="start-gantry"/);
    assert.match(html, /id="newRacerBtn" type="button"/);
    assert.match(html, /id="boothMonitor" hidden/);
    assert.match(html, /id="boothPodium"/);
    assert.match(html, /id="boothRecentRuns"/);
    assert.match(html, /id="dailyLeaderAvatar"/);
    assert.match(html, /href="\?board=1" target="_blank" rel="noopener"/);
    for (const stat of ["maxStreak", "cashOuts", "accuracy", "unbankedLost"]) {
        assert.match(html, new RegExp(`<strong id="${stat}">`));
    }

    assert.match(css, /font-family: "Russo One"/);
    assert.match(css, /font-family: "Barlow Condensed"/);
    assert.match(css, /font-family: "JetBrains Mono"/);
    assert.match(css, /grid-template-columns: 44px minmax\(0, 1fr\) 64px 76px;/);
    assert.match(css, /body\[data-view="board"\] > \.stage \{\s*display: none;/);
    assert.match(css, /\.monitor-columns span:nth-child\(3\),\s*\.monitor-columns span:nth-child\(4\),[\s\S]*?text-align: right;/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
    assert.match(css, /#resetBoardBtn\s*\{[^}]*border: 1px solid/);

    for (const asset of [
        "../public/favicon.svg",
        "../public/fonts/russo-one-400.woff2",
        "../public/fonts/barlow-condensed-700.woff2",
        "../public/fonts/barlow-condensed-900-italic.woff2",
        "../public/fonts/jetbrains-mono-700.woff2",
        "../public/logos/cloud9.svg",
        "../public/logos/jetbrains.svg",
        "../public/audio/bgm-menu.ogg",
        "../public/audio/bgm-race.ogg",
        "../public/audio/engine-loop.ogg",
    ]) {
        await access(new URL(asset, import.meta.url));
    }
});

test("menu music unlocks on interaction, runs through countdown/results, and steering does not restart it", () => {
    const fixture = createController();
    const originalInfo = console.info;
    console.info = () => {};
    try {
        fixture.activateWindow();
        fixture.windowListeners.pointerdown[0]();
        assert.ok(fixture.audioEvents.includes("menu-start"));
        fixture.game.update(0.1, 0.1);
        assert.ok(fixture.audioEvents.includes("menu-update"));

        fixture.game.startRun();
        fixture.game.update(3, 3);
        assert.equal(fixture.game.phase, "playing");
        assert.ok(fixture.audioEvents.includes("music-start-1"));
        const menuStartsDuringPlay = fixture.audioEvents.filter((event) => event === "menu-start").length;
        fixture.windowListeners.keydown[0]({ key: "ArrowRight", code: "ArrowRight", target: null, preventDefault() {} });
        assert.equal(fixture.game.state.lane, 2);
        assert.equal(fixture.audioEvents.filter((event) => event === "menu-start").length, menuStartsDuringPlay);

        fixture.game.state.timeRemaining = 0;
        fixture.game.update(0.01, 3.01);
        assert.equal(fixture.game.phase, "gameover");
        const menuStartsAtResult = fixture.audioEvents.filter((event) => event === "menu-start").length;
        assert.ok(menuStartsAtResult > menuStartsDuringPlay);
        fixture.game.update(0.1, 3.11);
        assert.ok(fixture.audioEvents.filter((event) => event === "menu-update").length >= 2);
    } finally {
        console.info = originalInfo;
        fixture.restoreStorage();
    }
});

function beginPlaying(fixture) {
    fixture.activateWindow();
    fixture.game.startRun();
    fixture.game.update(3, 3);
    assert.equal(fixture.game.phase, "playing");
}

test("starts only after the 3-second countdown and exposes lane steering and banking", () => {
    const fixture = createController();
    try {
        fixture.activateWindow();
        fixture.game.startRun();
        fixture.game.update(2.99, 2.99);
        assert.equal(fixture.game.phase, "countdown");
        assert.equal(fixture.game.state.timeRemaining, 75);
        fixture.game.update(0.01, 3);
        assert.equal(fixture.game.phase, "playing");
        assert.equal(fixture.game.state.timeRemaining, 75);

        fixture.game.moveLane(-1);
        assert.equal(fixture.game.state.lane, 0);
        fixture.game.setLane(1);
        fixture.game.state.pendingPoints = 420;
        fixture.game.state.streak = 4;
        fixture.game.cashOut();
        assert.equal(fixture.game.state.totalScore, 420);
        assert.equal(fixture.game.state.pendingPoints, 0);
        assert.equal(fixture.game.state.streak, 0);
        assert.equal(fixture.game.state.cashOuts, 1);
        assert.ok(fixture.audioEvents.includes("cashOut"));
    } finally {
        fixture.restoreStorage();
    }
});

test("Space banks during play, canvas taps select lanes, and tag typing stays isolated", () => {
    const fixture = createController();
    try {
        beginPlaying(fixture);
        fixture.game.setLane(0);
        fixture.canvas.listeners.pointerdown[0]({
            isPrimary: true,
            pointerType: "mouse",
            button: 0,
            clientX: 100 + 480 * 0.5,
            clientY: 185,
        });
        assert.equal(fixture.game.state.lane, 1);

        fixture.game.state.pendingPoints = 300;
        const keydown = fixture.windowListeners.keydown[0];
        keydown({ key: " ", code: "Space", target: null, preventDefault() {} });
        assert.equal(fixture.game.state.totalScore, 300);
        assert.equal(fixture.game.state.pendingPoints, 0);

        fixture.game.state.pendingPoints = 200;
        for (const key of [" ", "Shift", "a", "d"]) {
            keydown({ key, code: key === " " ? "Space" : key, target: fixture.ui.tagInput, preventDefault() {} });
        }
        assert.equal(fixture.game.state.pendingPoints, 200);
        assert.equal(fixture.game.state.lane, 1);
    } finally {
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});

test("manual and inactivity returns reset the complete booth visitor state", () => {
    const fixture = createController();
    const originalInfo = console.info;
    console.info = () => {};
    try {
        beginPlaying(fixture);
        fixture.game.state.pendingPoints = 500;
        fixture.game.state.transitionText = "STAGE 3: FINAL OVERDRIVE";
        fixture.game.state.entities.push({ id: 501, lane: 0, type: "core", depth: 0.4, value: 100 });
        fixture.game.contactEffects.push({ type: "pickup", x: 200, y: 200, points: 100, lostPoints: 0, age: 0 });
        fixture.ui.tagInput.value = "FAST";

        fixture.game.reset();
        assert.equal(fixture.game.phase, "attract");
        assert.equal(fixture.game.state.pendingPoints, 0);
        assert.equal(fixture.game.state.timeRemaining, 75);
        assert.equal(fixture.game.state.entities.length, 0);
        assert.equal(fixture.game.state.transitionText, "");
        assert.equal(fixture.game.contactEffects.length, 0);
        const manualResetId = fixture.ui.startNameInput.value;
        assert.match(manualResetId, /^RACER-\d+$/);
        assert.equal(fixture.ui.tagInput.value, manualResetId);

        beginPlaying(fixture);
        fixture.game.state.timeRemaining = 0;
        fixture.game.update(0.01, 3.01);
        assert.equal(fixture.game.phase, "gameover");
        fixture.ui.tagInput.value = "NEXT";
        fixture.game.update(25, 28.01);
        assert.equal(fixture.game.phase, "attract");
        assert.equal(fixture.game.state.timeRemaining, 75);
        assert.equal(fixture.game.state.entities.length, 0);
        assert.equal(fixture.game.contactEffects.length, 0);
        assert.match(fixture.ui.startNameInput.value, /^RACER-\d+$/);
        assert.notEqual(fixture.ui.startNameInput.value, manualResetId);
        assert.equal(fixture.ui.tagInput.value, fixture.ui.startNameInput.value);
    } finally {
        console.info = originalInfo;
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});

test("plays collision audio and renders the contact indicator on the same update", () => {
    const fixture = createController();
    try {
        beginPlaying(fixture);
        fixture.game.state.entities.push({
            id: 501,
            lane: 1,
            type: "core",
            depth: worldDepthForScreenDepth(CAR_DEPTH),
            value: 100,
        });
        fixture.game.update(0.15, 3.15);
        fixture.game.render(3.15);

        assert.equal(fixture.audioEvents.filter((event) => event === "hit").length, 1);
        assert.equal(fixture.game.contactEffects.length, 1);
        assert.ok(fixture.calls.some(([kind, text]) => kind === "fillText" && text === "+100"));

        fixture.game.update(0.01, 3.16);
        assert.equal(fixture.audioEvents.filter((event) => event === "hit").length, 1);
        assert.equal(fixture.game.contactEffects.length, 1);
        fixture.game.update(0.6, 3.76);
        assert.equal(fixture.game.contactEffects.length, 0);
    } finally {
        fixture.restoreStorage();
    }
});

test("shares the generated run image from gameover and exposes the native-share result", async () => {
    const fixture = createController();
    try {
        beginPlaying(fixture);
        assert.ok(fixture.audioEvents.includes("music-start-1"));
        fixture.game.state.totalScore = 840;
        fixture.game.state.maxStreak = 6;
        fixture.game.state.timeRemaining = 0;
        fixture.game.update(0.01, 3.01);
        assert.equal(fixture.game.phase, "gameover");

        fixture.ui.shareCardBtn.click();
        await new Promise((resolve) => setImmediate(resolve));

        assert.equal(fixture.sharedPayload.title, "STRATOS REDLINE");
        assert.equal(fixture.sharedPayload.files[0].name, "stratos-redline-card.png");
        assert.match(fixture.sharedPayload.text, /RACER-\d+.*840/s);
        assert.equal(fixture.ui.shareStatus.textContent, "COLLECTOR CARD SHARED");
    } finally {
        fixture.restoreStorage();
    }
});

test("maps scaled pointer positions to lanes and isolates player-tag shortcuts", () => {
    const fixture = createController();
    try {
        beginPlaying(fixture);
        fixture.canvas.listeners.pointerdown[0]({
            isPrimary: true,
            pointerType: "mouse",
            button: 0,
            clientX: 100 + 480 * 0.8,
            clientY: 185,
        });
        assert.equal(fixture.game.state.lane, 2);

        fixture.game.state.pendingPoints = 300;
        const keydown = fixture.windowListeners.keydown[0];
        keydown({ key: "e", code: "KeyE", target: fixture.ui.tagInput, preventDefault() {} });
        assert.equal(fixture.game.state.pendingPoints, 300);
        keydown({ key: "e", code: "KeyE", target: null, preventDefault() {} });
        assert.equal(fixture.game.state.totalScore, 300);
    } finally {
        fixture.restoreStorage();
    }
});

test("sizes the canvas backing store to the tall mobile viewport without stretching its logical units", () => {
    const fixture = createController();
    try {
        fixture.canvas.rect = { left: 0, top: 0, width: 375, height: 654 };
        fixture.windowRef.innerWidth = 375;
        fixture.windowRef.innerHeight = 812;
        fixture.activateWindow();
        fixture.windowListeners.resize[0]();
        assert.equal(fixture.canvas.height, 1674);

        fixture.game.startRun();
        fixture.game.update(3, 3);
        fixture.canvas.listeners.pointerdown[0]({
            isPrimary: true,
            pointerType: "touch",
            pointerId: 7,
            button: 0,
            clientX: 300,
            clientY: 600,
        });
        fixture.canvas.listeners.pointerup[0]({ pointerId: 7, clientX: 300, clientY: 600 });
        assert.equal(fixture.game.state.lane, 2);

        fixture.game.render(1);
        assert.ok(fixture.calls.some(([kind, x, y, width, height]) =>
            kind === "clearRect" && x === 0 && y === 0 && width === 960 && height === 1674
        ));
    } finally {
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});

test("logs one gameover summary, auto-saves once, and updates the saved racer name", () => {
    const fixture = createController();
    const summaries = [];
    const originalInfo = console.info;
    console.info = (summary) => summaries.push(summary);
    try {
        fixture.activateWindow();
        beginPlaying(fixture);
        fixture.game.state.totalScore = 700;
        fixture.game.state.pendingPoints = 200;
        fixture.game.state.hits = 4;
        fixture.game.state.maxStreak = 3;
        fixture.game.state.timeRemaining = 0;
        fixture.game.update(75, 78);
        fixture.game.update(0.1, 78.1);
        assert.equal(fixture.game.phase, "gameover");
        assert.equal(summaries.length, 1);
        assert.deepEqual(summaries[0], {
            finalScore: 700,
            unbankedLost: 200,
            maxStreak: 3,
            hits: 4,
            chokes: 0,
            cashOuts: 0,
        });
        fixture.activateWindow();
        fixture.game.render(80);
        assert.ok(fixture.calls.some(([kind, text]) => kind === "fillText" && text === "SAVED POINTS"));
        assert.equal(fixture.ui.finalScore.textContent, "700");
        const savedEntries = JSON.parse(fixture.values.get("stratos_redline_leaderboard_v1"));
        assert.equal(savedEntries.length, 1);
        const entryId = savedEntries[0].id;
        assert.match(savedEntries[0].tag, /^RACER-\d+$/);
        assert.equal(fixture.ui.saveScoreBtn.hidden, true);

        fixture.ui.tagInput.value = "AB12";
        fixture.ui.tagInput.listeners.input[0]();
        const updatedEntries = JSON.parse(fixture.values.get("stratos_redline_leaderboard_v1"));
        assert.equal(updatedEntries.length, 1);
        assert.equal(updatedEntries[0].id, entryId);
        assert.equal(updatedEntries[0].tag, "AB12");
        assert.match(fixture.ui.leaderboardStatus.textContent, /RACER ID UPDATED/);
        assert.equal(fixture.ui.leaderboardList.children[0].style.animationDelay, "0ms");
    } finally {
        console.info = originalInfo;
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});

test("pre-run racer IDs are generated by default, editable, and input shortcuts stay isolated", () => {
    const fixture = createController();
    try {
        fixture.activateWindow();
        assert.match(fixture.ui.startNameInput.value, /^RACER-\d+$/);
        fixture.ui.startNameInput.value = "stratoschamp25";
        fixture.ui.startNameInput.listeners.input[0]();
        assert.equal(fixture.ui.startNameInput.value, "STRATOSCHAMP");

        const keydown = fixture.windowListeners.keydown[0];
        keydown({ key: " ", code: "Space", target: fixture.ui.startNameInput, preventDefault() {} });
        keydown({ key: "Shift", code: "ShiftLeft", target: fixture.ui.startNameInput, preventDefault() {} });
        assert.equal(fixture.game.phase, "attract");
        fixture.game.startRun();
        assert.equal(fixture.ui.tagInput.value, "STRATOSCHAMP");

        const blank = createController();
        try {
            blank.activateWindow();
            const generatedId = blank.ui.startNameInput.value;
            assert.match(generatedId, /^RACER-\d+$/);
            blank.game.startRun();
            assert.equal(blank.ui.tagInput.value, generatedId);
            blank.game.reset();
            assert.match(blank.ui.startNameInput.value, /^RACER-\d+$/);
            assert.notEqual(blank.ui.startNameInput.value, generatedId);
        } finally {
            blank.restoreStorage();
        }
    } finally {
        fixture.restoreStorage();
    }
});

test("renders a full-size designed empty leaderboard state", () => {
    const fixture = createController();
    try {
        const [emptyRow] = fixture.ui.leaderboardList.children;
        assert.equal(emptyRow.className, "empty-board");
        assert.deepEqual(emptyRow.children.map((child) => child.textContent), [
            "GRID OPEN",
            "NO RUNS RECORDED YET",
            "SET THE FIRST PACE",
        ]);
    } finally {
        fixture.restoreStorage();
    }
});

test("separates Play Again rematch from New Racer handoff and keeps tag edits static", () => {
    const fixture = createController();
    const originalInfo = console.info;
    console.info = () => {};
    try {
        fixture.activateWindow();
        fixture.ui.startNameInput.value = "PLAYER-A";
        fixture.ui.startNameInput.listeners.input[0]();
        beginPlaying(fixture);
        fixture.game.state.totalScore = 500;
        fixture.game.state.timeRemaining = 0;
        fixture.game.update(0.01, 3.01);
        assert.equal(fixture.game.phase, "gameover");
        assert.equal(fixture.ui.tagInput.value, "PLAYER-A");

        fixture.ui.tagInput.value = "ACE-A";
        fixture.ui.tagInput.listeners.input[0]();
        assert.match(fixture.ui.leaderboardList.children[0].className, /\bis-static-row\b/);

        fixture.ui.tagInput.value = "";
        fixture.ui.tagInput.listeners.blur[0]();
        assert.equal(fixture.ui.tagInput.value, "ACE-A");

        fixture.ui.playAgainBtn.click();
        assert.equal(fixture.game.phase, "countdown");
        assert.equal(fixture.ui.startNameInput.value, "ACE-A");

        fixture.game.update(3, 6.01);
        fixture.game.state.timeRemaining = 0;
        fixture.game.update(0.01, 6.02);
        assert.equal(fixture.game.phase, "gameover");

        fixture.ui.newRacerBtn.click();
        assert.equal(fixture.game.phase, "attract");
        assert.match(fixture.ui.startNameInput.value, /^RACER-\d+$/);
        assert.notEqual(fixture.ui.startNameInput.value, "ACE-A");
    } finally {
        console.info = originalInfo;
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});

test("renders near-miss callouts and triggers final-8s finish-line cash-out alarms", () => {
    const fixture = createController();
    try {
        beginPlaying(fixture);
        fixture.game.state.entities.push({
            id: 901,
            lane: 0,
            type: "wipeout",
            depth: worldDepthForScreenDepth(CAR_DEPTH - 0.06),
            value: 0,
        });
        fixture.game.update(0.45, 3.45);
        fixture.game.render(3.45);
        assert.ok(fixture.audioEvents.includes("near-miss"));
        assert.ok(fixture.calls.some(([kind, text]) => kind === "fillText" && text === "CLOSE +40"));

        fixture.calls.length = 0;
        fixture.game.state.stage = 3;
        fixture.game.state.pendingPoints = 450;
        fixture.game.state.timeRemaining = 4.6;
        fixture.game.simulation.elapsedTime = 70.4;
        fixture.game.update(0.1, 3.55);
        fixture.game.render(3.55);
        assert.equal(fixture.cashOutBtn.dataset.urgent, "true");
        assert.ok(fixture.audioEvents.includes("finish-warning"));
        assert.ok(fixture.calls.some(([kind, text]) =>
            kind === "fillText" && /FINISH IN 5s\. SAVE 450 NOW!/.test(text)
        ));
        assert.ok(fixture.calls.some(([kind, text]) => kind === "fillText" && text === "POINTS AT RISK ARE LOST AT 0.0s"));
    } finally {
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});

test("runs live attract demo-bot, F1 5-light countdown progression, and Space replay on gameover", () => {
    const fixture = createController();
    const originalInfo = console.info;
    console.info = () => {};
    try {
        fixture.activateWindow();
        fixture.game.update(0.5, 0.5);
        fixture.game.render(0.5);
        assert.equal(fixture.game.state.timeRemaining, 75);
        assert.ok(!fixture.calls.some(([kind, text]) => kind === "fillText" && text === "SAVED POINTS"));

        fixture.game.startRun();
        assert.equal(fixture.ui.countdownView.dataset.lights, "1");
        fixture.game.update(0.8, 1.3);
        assert.equal(fixture.ui.countdownView.dataset.lights, "3");
        fixture.game.update(0.8, 2.1);
        assert.equal(fixture.ui.countdownView.dataset.lights, "5");
        fixture.game.update(0.8, 2.9);
        assert.equal(fixture.ui.countdownView.dataset.lights, "go");
        fixture.game.update(0.7, 3.6);
        assert.equal(fixture.game.phase, "playing");

        fixture.game.state.timeRemaining = 0;
        fixture.game.update(0.01, 3.61);
        assert.equal(fixture.game.phase, "gameover");

        const keydown = fixture.windowListeners.keydown[0];
        keydown({ key: " ", code: "Space", target: null, preventDefault() {} });
        assert.equal(fixture.game.phase, "countdown");
    } finally {
        console.info = originalInfo;
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});

test("toggles the mobile leaderboard sheet cleanly and auto-closes it when launching a run", () => {
    const fixture = createController();
    try {
        fixture.activateWindow();
        assert.equal(fixture.ui.overlay.dataset.mobileBoard, "closed");
        assert.equal(fixture.ui.mobileBoardBtn.hidden, false);

        fixture.ui.mobileBoardBtn.click();
        assert.equal(fixture.ui.overlay.dataset.mobileBoard, "open");
        assert.equal(fixture.ui.mobileBoardBtn.attributes["aria-expanded"], "true");

        const keydown = fixture.windowListeners.keydown[0];
        keydown({ key: "Escape", code: "Escape", target: null, preventDefault() {} });
        assert.equal(fixture.ui.overlay.dataset.mobileBoard, "closed");

        fixture.ui.mobileBoardBtn.click();
        assert.equal(fixture.ui.overlay.dataset.mobileBoard, "open");
        fixture.ui.closeBoardBtn.click();
        assert.equal(fixture.ui.overlay.dataset.mobileBoard, "closed");

        fixture.ui.mobileBoardBtn.click();
        fixture.game.startRun();
        assert.equal(fixture.game.phase, "countdown");
        assert.equal(fixture.ui.overlay.dataset.mobileBoard, "closed");
        assert.equal(fixture.ui.mobileBoardBtn.hidden, true);
    } finally {
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});