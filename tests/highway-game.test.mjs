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

const { SkylineClutchGraybox } = await import("../src/highwayGame.ts");
const { renderHighway } = await import("../src/highwayRenderer.ts");

function makeElement(value = "") {
    return {
        hidden: false,
        disabled: false,
        textContent: "",
        value,
        style: {},
        dataset: {},
        listeners: {},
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
        fillText: (...args) => calls.push(["fillText", ...args]),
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
    values.set("skyline_clutch_leaderboard_v1", "[]");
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
        game = new SkylineClutchGraybox(canvas, cashOutBtn, audio, ui);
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

test("highway HUD stays unboxed and stage/multiplier accents evolve with the run", () => {
    const fixture = createController();
    try {
        const { game, context, calls } = fixture;
        game.state.stage = 1;
        game.state.streak = 0;
        renderHighway(context, game.state, 10, false);
        const stageOneFillStyles = calls.filter(([kind]) => kind === "fillRect").map((call) => call[5]);
        assert.ok(stageOneFillStyles.includes("#00aeef"));
        for (const label of ["STAGE", "TIME", "BANKED", "AT-RISK", "MULT"]) {
            assert.ok(calls.some(([kind, text]) => kind === "fillText" && text === label));
        }
        assert.ok(calls.some(([kind, x, y, width, height]) =>
            kind === "fillRect" && x === 20 && y === 45 && width === 920 && height === 1
        ));
        assert.ok(!calls.some(([kind, x, y, width, height]) =>
            kind === "fillRect" && x === 20 && y === 38 && width === 920 && height > 40
        ));

        calls.length = 0;
        game.state.stage = 3;
        game.state.streak = 8;
        renderHighway(context, game.state, 12, false);
        const finalStageFillStyles = calls.filter(([kind]) => kind === "fillRect").map((call) => call[5]);
        assert.ok(finalStageFillStyles.includes("#ffbd55"));
        assert.ok(finalStageFillStyles.includes("#ff6f91"));

        calls.length = 0;
        game.state.transitionRemaining = 2.4;
        game.state.transitionText = "STAGE 3: FINAL OVERDRIVE";
        renderHighway(context, game.state, 12, false);
        assert.ok(calls.some(([kind, text]) => kind === "fillText" && text === "STAGE 3: FINAL OVERDRIVE"));
        assert.ok(calls.some(([kind, x, y, width, height]) =>
            kind === "fillRect" && width === 420 && height === 1 && x === 270
        ));
        assert.ok(!calls.some(([kind]) => kind === "strokeRect"));
    } finally {
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});

test("attract and result styling keeps motion decorative, reduced-motion safe, and replay prominent", async () => {
    const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
    assert.doesNotMatch(html, /\.game-overlay\[data-phase="attract"\]::after|attract-light-run/);
    assert.match(html, /@keyframes phase-gameover-in[\s\S]*?translateY\(18px\)/);
    assert.match(html, /\.game-overlay\[data-phase="gameover"\]::before[\s\S]*?animation: result-breathe/);
    assert.match(html, /<div class="attract-scene" aria-hidden="true">[\s\S]*?class="attract-road"[\s\S]*?class="attract-markings"[\s\S]*?<g class="attract-car-placement" transform="translate\(744 650\) scale\(0\.8\)">\s*<g class="attract-car">[\s\S]*?class="attract-exhaust"[\s\S]*?<section id="attractView"/);
    assert.match(html, /\.game-overlay\[data-phase="attract"\] > \.attract-scene\s*\{[^}]*position: absolute;[^}]*display: block;/);
    assert.match(html, /@media \(max-width: 768px\), \(orientation: portrait\)[\s\S]*?\.game-overlay\[data-phase="attract"\] > \.attract-scene\s*\{[^}]*height: 100dvh;/);
    assert.match(html, /\.attract-markings\s*\{[^}]*animation: attract-road-scroll/);
    assert.doesNotMatch(html, /attract-speed-lines|stroke-dasharray: 18 42|attract-light-run|repeating-linear-gradient\(90deg/);
    assert.doesNotMatch(html, /M581 353 596 353 477 620 460 620|M850 353 865 353 1000 620 983 620/);
    assert.match(html, /M720 358 720 560M713 358 631 560M727 358 809 560/);
    assert.match(html, /@keyframes attract-car-cruise[\s\S]*?translateX\(-10%\)[\s\S]*?translateX\(10%\)[\s\S]*?rotate\(1\.7deg\)/);
    assert.match(html, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.attract-car \{ animation: attract-car-cruise-reduced 5s ease-in-out infinite !important; \}/);
    assert.match(html, /@keyframes attract-car-cruise-reduced[\s\S]*?translateX\(-7%\)[\s\S]*?translateX\(7%\)/);
    assert.match(html, /\.attract-exhaust\s*\{[^}]*animation: attract-exhaust-thrust/);
    assert.match(html, /\.game-overlay\[data-phase="attract"\] #attractView > #startBtn \{ animation-delay: 260ms; \}/);
    assert.match(html, /#startBtn::before\s*\{[^}]*animation: start-button-sheen/);
    const bodyStyles = html.match(/body\s*\{([^}]*)\}/)?.[1] ?? "";
    assert.match(bodyStyles, /font-family: var\(--font-race\);/);
    assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg" \/>/);
    assert.match(html, /--font-race: "Barlow Condensed", "Arial Narrow", "Roboto Condensed", Bahnschrift, "Segoe UI", sans-serif;/);
    assert.match(html, /--font-data: "JetBrains Mono", ui-monospace/);
    assert.match(html, /Collect mint Energy Cores · Graze hazards for Near-Miss bonus/);
    assert.match(html, /Cash out BEFORE 0\.0s — unbanked points wipe at the flag/);
    assert.match(html, /id="newRacerBtn" type="button">NEW RACER<\/button>/);
    for (const asset of [
        "../public/favicon.svg",
        "../public/fonts/barlow-condensed-700.woff2",
        "../public/fonts/barlow-condensed-900-italic.woff2",
        "../public/fonts/jetbrains-mono-700.woff2",
    ]) {
        await access(new URL(asset, import.meta.url));
    }
    assert.match(html, /#attractView h1\s*\{[^}]*font-family: var\(--font-display\);[^}]*font-style: italic;/);
    const startButtonStyles = html.match(/^        #startBtn \{([^}]*)\}/m)?.[1] ?? "";
    assert.match(startButtonStyles, /width: min\(100%, 300px\);/);
    assert.match(startButtonStyles, /min-height: 54px;/);
    assert.match(html, /\.attract-car-placement \{\s*transform: translate\(744px, 650px\) scale\(0\.46\);[\s\S]*?transform-origin: 0 0;/);
    assert.match(html, /\.attract-car \{\s*opacity: 0\.08;[\s\S]*?drop-shadow\(0 0 8px/);
    assert.match(html, /\.attract-markings \{ display: none; \}/);
    assert.match(html, /#startBtn \{\s*width: min\(100%, 260px\);\s*min-height: 50px;/);
    assert.match(html, /<button id="startBtn" type="button">[\s\S]*?class="start-cta-mark"[\s\S]*?<strong>START RUN<\/strong>[\s\S]*?class="start-cta-arrow"/);
    const stageStyles = html.match(/\.stage\s*\{([^}]*)\}/)?.[1] ?? "";
    assert.match(stageStyles, /width: min\(100vw, calc\(100dvh \* 16 \/ 9\)\);/);
    assert.match(stageStyles, /box-shadow: none;/);
    assert.doesNotMatch(stageStyles, /border(?:-radius)?:/);
    assert.doesNotMatch(html, /\.game-overlay\[data-phase="attract"\]\s*>\s*\.attract-scene\s*\{[^}]*display:\s*none/);
    assert.match(html, /\.game-overlay\[data-phase="gameover"\] #gameoverView \.final-score-block[\s\S]*?animation: content-rise-in/);
    assert.match(html, /\.game-overlay\[data-phase="gameover"\] #leaderboardList li[\s\S]*?animation: leaderboard-row-in/);
    assert.match(html, /\.game-overlay\[data-phase="attract"\] #attractView > \*,[\s\S]*?\.attract-markings,[\s\S]*?animation: none(?: !important)?;/);
    assert.match(html, /\.card-preview-frame::after \{ animation: none !important; \}/);
    assert.doesNotMatch(html, /\.stat-card\s*\{[^}]*border/);
    assert.doesNotMatch(html, /\.archetype-summary\s*\{[^}]*border/);
    assert.doesNotMatch(html, /#leaderboardList li\s*\{[^}]*border-bottom/);
    assert.match(html, /\.stage:has\(> #gameOverlay\[data-phase="playing"\]\) > #gameCanvas \{ animation: gameplay-reveal/);
    assert.match(html, /@keyframes gameplay-reveal[\s\S]*?filter: brightness\(1\.3\)/);
    assert.match(html, /@keyframes collector-sheen[\s\S]*?background-position: -110% 0/);
    assert.match(html, /min-height: clamp\(56px, 12vw, 72px\)/);
    assert.match(html, /min-height: min\(72vw, 58dvh\)/);
    assert.match(html, /\.card-preview-frame::after[\s\S]*?animation: collector-sheen/);
    assert.match(html, /grid-template-columns: 44px minmax\(0, 1fr\) 64px 76px;/);
    assert.match(html, /\.stage:has\(> #gameOverlay\[data-phase="attract"\]\) > #gameCanvas,[\s\S]*?display: none;/);
    assert.match(html, /<header class="utility-bar">\s*<!--[^]*?-->/);
    assert.match(html, /data-logo-slot="jetbrains"[^>]*aria-label="JetBrains logo slot"/);
    assert.match(html, /data-logo-slot="cloud9"[^>]*aria-label="Cloud9 logo slot"/);
    assert.doesNotMatch(html, /<header class="utility-bar">\s*<span>SKYLINE CLUTCH/);
    assert.ok(html.indexOf('id="playAgainBtn"') < html.indexOf('class="card-preview-frame"'));
    assert.match(html, /<div class="card-actions">[\s\S]*?id="shareCardBtn"[\s\S]*?id="downloadCardBtn"[\s\S]*?id="shareStatus"/);
    assert.match(html, /<p class="start-hint">SPACE TO START · CLICK TO RACE<\/p>/);
    assert.match(html, /id="startNameInput" type="text" maxlength="12"/);
    assert.match(html, /<strong>YOUR RACER ID<\/strong>/);
    assert.doesNotMatch(html, /OPTIONAL · BLANK GETS A UNIQUE CALLSIGN/);
    assert.match(html, /#leaderboardList li\.empty-board\s*\{[^}]*min-height: clamp\(180px, 27\.25cqw, 270px\);/);
    assert.match(html, /#leaderboardList li\.empty-board\s*\{[^}]*display: flex;/);
    assert.match(html, /#leaderboardList li\.empty-board \{ min-height: 394px; \}/);
    assert.match(html, /EDIT RACER ID <small>UPDATES YOUR SCORE \+ CARD LIVE<\/small>/);
    assert.match(html, /id="dailyLeaderAvatar"/);
    assert.match(html, /\.monitor-avatar\s*\{/);
    assert.match(html, /#resetBoardBtn\s*\{[^}]*border: 1px solid rgba\(148, 185, 217, 0\.5\)/);
    for (const stat of ["maxStreak", "hits", "chokes", "cashOuts", "accuracy", "unbankedLost"]) {
        assert.match(html, new RegExp(`<strong id="${stat}">`));
    }
    assert.match(html, /href="\?board=1" target="_blank" rel="noopener"/);
    assert.match(html, /id="boothMonitor" class="booth-monitor" hidden/);
    assert.match(html, /body\[data-view="board"\] > \.stage \{ display: none; \}/);
    assert.match(html, /\.monitor-columns span:nth-child\(3\),\s*\.monitor-columns span:nth-child\(4\)\s*\{\s*text-align: right;/);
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
        fixture.game.state.entities.push({ id: 501, lane: 1, type: "core", depth: 0.38, value: 100 });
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

        assert.equal(fixture.sharedPayload.title, "SKYLINE CLUTCH");
        assert.equal(fixture.sharedPayload.files[0].name, "skyline-clutch-card.png");
        assert.match(fixture.sharedPayload.text, /RACER-\d+.*840/s);
        assert.equal(fixture.ui.shareStatus.textContent, "CLUTCH CARD SHARED");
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
        assert.ok(fixture.calls.some(([kind, text]) => kind === "fillText" && text === "STAGE"));
        assert.equal(fixture.ui.finalScore.textContent, "700");
        const savedEntries = JSON.parse(fixture.values.get("skyline_clutch_leaderboard_v1"));
        assert.equal(savedEntries.length, 1);
        const entryId = savedEntries[0].id;
        assert.match(savedEntries[0].tag, /^RACER-\d+$/);
        assert.equal(fixture.ui.saveScoreBtn.hidden, true);

        fixture.ui.tagInput.value = "AB12";
        fixture.ui.tagInput.listeners.input[0]();
        const updatedEntries = JSON.parse(fixture.values.get("skyline_clutch_leaderboard_v1"));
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
        fixture.ui.startNameInput.value = "skylinechamp25";
        fixture.ui.startNameInput.listeners.input[0]();
        assert.equal(fixture.ui.startNameInput.value, "SKYLINECHAMP");

        const keydown = fixture.windowListeners.keydown[0];
        keydown({ key: " ", code: "Space", target: fixture.ui.startNameInput, preventDefault() {} });
        keydown({ key: "Shift", code: "ShiftLeft", target: fixture.ui.startNameInput, preventDefault() {} });
        assert.equal(fixture.game.phase, "attract");
        fixture.game.startRun();
        assert.equal(fixture.ui.tagInput.value, "SKYLINECHAMP");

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
        fixture.game.state.entities.push({ id: 901, lane: 0, type: "wipeout", depth: 0.56, value: 0 });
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
            kind === "fillText" && /FINISH IN 5s — CASH OUT 450 NOW!/.test(text)
        ));
    } finally {
        fixture.restoreWindow();
        fixture.restoreStorage();
    }
});