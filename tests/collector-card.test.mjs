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

const { computeArchetype } = await import("../src/archetype.ts");
const {
    COLLECTOR_CARD_HEIGHT,
    COLLECTOR_CARD_WIDTH,
    computeCardRarity,
    downloadCollectorCard,
    getCollectorRunCode,
    renderCollectorCard,
    shareCollectorCard,
} = await import("../src/collectorCard.ts");

const baseStats = {
    totalScore: 0,
    unbankedLost: 0,
    maxStreak: 0,
    hits: 0,
    chokes: 0,
    cashOuts: 0,
};

function createCardContext(calls) {
    return {
        fillRect: (...args) => calls.push(["fillRect", ...args]),
        strokeRect: (...args) => calls.push(["strokeRect", ...args]),
        fillText: (...args) => calls.push(["fillText", ...args]),
        beginPath: () => calls.push(["beginPath"]),
        moveTo: (...args) => calls.push(["moveTo", ...args]),
        lineTo: (...args) => calls.push(["lineTo", ...args]),
        quadraticCurveTo: (...args) => calls.push(["quadraticCurveTo", ...args]),
        closePath: () => calls.push(["closePath"]),
        fill: () => calls.push(["fill"]),
        stroke: () => calls.push(["stroke"]),
        save: () => calls.push(["save"]),
        restore: () => calls.push(["restore"]),
        translate: (...args) => calls.push(["translate", ...args]),
        scale: (...args) => calls.push(["scale", ...args]),
        createLinearGradient: (...args) => {
            calls.push(["createLinearGradient", ...args]);
            return { addColorStop: (...stopArgs) => calls.push(["addColorStop", ...stopArgs]) };
        },
    };
}

test("assigns original run archetypes using prioritized stat thresholds", () => {
    assert.equal(computeArchetype({
        ...baseStats,
        totalScore: 1200,
        maxStreak: 8,
        cashOuts: 1,
        chokes: 1,
        unbankedLost: 900,
    }).title, "ICE-COLD CLOSER");

    assert.equal(computeArchetype({
        ...baseStats,
        totalScore: 400,
        unbankedLost: 500,
    }).title, "GREED OVERLORD");

    assert.equal(computeArchetype({
        ...baseStats,
        totalScore: 1000,
        unbankedLost: 250,
        cashOuts: 3,
    }).title, "CALCULATED SAVER");

    assert.equal(computeArchetype({
        ...baseStats,
        hits: 5,
        chokes: 3,
    }).title, "HIGH-VOLTAGE RISKER");
    assert.equal(computeArchetype(baseStats).title, "STAGE ROOKIE");
});

test("assigns collector rarity at score-and-streak thresholds with a stable run code", () => {
    assert.equal(computeCardRarity({ ...baseStats, totalScore: 1499, maxStreak: 20 }).title, "ROOKIE");
    assert.equal(computeCardRarity({ ...baseStats, totalScore: 1500, maxStreak: 4 }).title, "CIRCUIT");
    assert.equal(computeCardRarity({ ...baseStats, totalScore: 5000, maxStreak: 8 }).title, "APEX");
    assert.equal(computeCardRarity({ ...baseStats, totalScore: 10000, maxStreak: 12 }).title, "OVERDRIVE");

    const stats = { ...baseStats, totalScore: 750, unbankedLost: 100, maxStreak: 6, hits: 8, chokes: 2, cashOuts: 3 };
    assert.match(getCollectorRunCode(stats), /^RUN #\d{3}$/);
    assert.equal(getCollectorRunCode(stats), getCollectorRunCode({ ...stats }));
    assert.notEqual(getCollectorRunCode(stats), getCollectorRunCode({ ...stats, totalScore: 751 }));
});

test("renders requested card content and defines zero-attempt accuracy as zero", () => {
    const calls = [];
    const ctx = createCardContext(calls);

    renderCollectorCard(ctx, {
        ...baseStats,
        totalScore: 750,
        unbankedLost: 100,
        maxStreak: 6,
        hits: 8,
        chokes: 2,
        cashOuts: 3,
    }, "c9!");

    const labels = calls.filter(([kind]) => kind === "fillText").map(([, text]) => text);
    assert.ok(calls.some(([kind, x, y, width, height]) =>
        kind === "fillRect" && x === 0 && y === 0 &&
        width === COLLECTOR_CARD_WIDTH && height === COLLECTOR_CARD_HEIGHT
    ));
    assert.ok(labels.includes("STRATOS REDLINE"));
    assert.ok(labels.includes("C9"));
    assert.ok(labels.includes("CALCULATED SAVER"));
    assert.ok(labels.includes("SAVED POINTS"));
    assert.ok(labels.includes("SAVES"));
    assert.ok(labels.includes("POINTS LOST"));
    assert.ok(labels.includes("ROOKIE"));
    assert.ok(labels.includes(getCollectorRunCode({
        ...baseStats,
        totalScore: 750,
        unbankedLost: 100,
        maxStreak: 6,
        hits: 8,
        chokes: 2,
        cashOuts: 3,
    })));
    assert.ok(labels.includes("750"));
    assert.ok(labels.includes("6"));
    assert.ok(labels.includes("3"));
    assert.ok(labels.includes("100"));
    assert.ok(labels.includes("80%"));
    assert.ok(calls.some(([kind]) => kind === "createLinearGradient"));
    assert.ok(calls.some(([kind]) => kind === "strokeRect"));
    assert.ok(calls.some(([kind]) => kind === "beginPath"));

    calls.length = 0;
    renderCollectorCard(ctx, baseStats);
    assert.ok(calls.some(([kind, text]) => kind === "fillText" && text === "0%"));
    assert.ok(calls.some(([kind, text]) => kind === "fillText" && text === "GT SUPERCAR"));

    calls.length = 0;
    renderCollectorCard(ctx, baseStats, "MOTO", "bike");
    assert.ok(calls.some(([kind, text]) => kind === "fillText" && text === "APEX SUPERBIKE"));
});

test("downloads an 800x420 PNG with a sanitized tag and removes the temporary link", () => {
    const calls = [];
    const ctx = createCardContext(calls);
    const links = [];
    const documentRef = {
        body: {
            children: [],
            append(link) {
                this.children.push(link);
            },
        },
        createElement(tag) {
            if (tag === "canvas") {
                return {
                    width: 0,
                    height: 0,
                    getContext: () => ctx,
                    toDataURL: (type) => `data:${type};base64,card`,
                };
            }
            const link = {
                style: {},
                click() {
                    this.clicked = true;
                },
                remove() {
                    this.removed = true;
                    documentRef.body.children = documentRef.body.children.filter((child) => child !== link);
                },
            };
            links.push(link);
            return link;
        },
    };

    downloadCollectorCard({ ...baseStats, hits: 1 }, "a-b!9", documentRef);

    assert.equal(links.length, 1);
    assert.equal(links[0].download, "stratos-redline-card.png");
    assert.equal(links[0].href, "data:image/png;base64,card");
    assert.equal(links[0].clicked, true);
    assert.equal(links[0].removed, true);
    assert.equal(documentRef.body.children.length, 0);
    assert.equal(links[0].style.display, "none");
    assert.ok(calls.some(([kind, text]) => kind === "fillText" && text === "A-B9"));
});

function createShareDocument() {
    const calls = [];
    const links = [];
    const ctx = createCardContext(calls);
    const documentRef = {
        body: { append(link) { links.push(link); } },
        defaultView: { File: class File extends Blob { constructor(parts, name, options) { super(parts, options); this.name = name; } } },
        createElement(tag) {
            if (tag === "canvas") {
                return {
                    width: 0,
                    height: 0,
                    getContext: () => ctx,
                    toDataURL: (type) => `data:${type};base64,Y2FyZA==`,
                    toBlob: (callback) => callback(new Blob(["card"], { type: "image/png" })),
                };
            }
            const link = { style: {}, click() { this.clicked = true; }, remove() { this.removed = true; } };
            return link;
        },
    };
    return { documentRef, calls, links };
}

test("shares the generated card image and caption when native file sharing is supported", async () => {
    const { documentRef, calls, links } = createShareDocument();
    let payload;
    let shareInvoked = false;
    const navigatorRef = {
        canShare: ({ files }) => files.length === 1,
        share: async (value) => { shareInvoked = true; payload = value; },
        clipboard: { writeText: async () => assert.fail("native share should not use clipboard") },
    };

    const sharing = shareCollectorCard({ ...baseStats, totalScore: 840, maxStreak: 6, cashOuts: 2 }, "ACE", documentRef, navigatorRef);
    assert.equal(shareInvoked, true, "navigator.share must run within the button's activation");
    const result = await sharing;

    assert.equal(result.status, "shared");
    assert.equal(payload.files[0].name, "stratos-redline-card.png");
    assert.match(payload.text, /ACE.*840/s);
    assert.match(payload.text, /ROOKIE.*RUN #\d{3}/);
    assert.ok(calls.some(([kind, text]) => kind === "fillText" && text === "ACE"));
    assert.equal(links.length, 0);
});

test("falls back to downloading the card and copying a caption when native sharing is unavailable", async () => {
    const { documentRef, links } = createShareDocument();
    let copied = "";
    const navigatorRef = { clipboard: { writeText: async (caption) => { copied = caption; } } };

    const result = await shareCollectorCard({ ...baseStats, totalScore: 230 }, "PLY", documentRef, navigatorRef);

    assert.equal(result.status, "fallback");
    assert.equal(result.copied, true);
    assert.match(copied, /PLY.*230/s);
    assert.equal(links.length, 1);
    assert.equal(links[0].download, "stratos-redline-card.png");
    assert.equal(links[0].clicked, true);
    assert.equal(links[0].removed, true);
});

test("does not trigger fallback downloads for a cancelled native share", async () => {
    const { documentRef, links } = createShareDocument();
    let copied = false;
    const navigatorRef = {
        canShare: () => true,
        share: async () => { throw new DOMException("Cancelled", "AbortError"); },
        clipboard: { writeText: async () => { copied = true; } },
    };

    const result = await shareCollectorCard(baseStats, "PLY", documentRef, navigatorRef);

    assert.equal(result.status, "cancelled");
    assert.equal(copied, false);
    assert.equal(links.length, 0);
});

test("falls back after native share rejection and reports clipboard write failures", async () => {
    const { documentRef, links } = createShareDocument();
    const navigatorRef = {
        canShare: () => true,
        share: async () => { throw new Error("Native sharing unavailable"); },
        clipboard: { writeText: async () => { throw new Error("Clipboard unavailable"); } },
    };

    const result = await shareCollectorCard({ ...baseStats, totalScore: 500 }, "ACE", documentRef, navigatorRef);

    assert.equal(result.status, "fallback");
    assert.equal(result.copied, false);
    assert.equal(links.length, 1);
    assert.equal(links[0].clicked, true);
    assert.equal(links[0].removed, true);
});