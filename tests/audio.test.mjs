import assert from "node:assert/strict";
import test from "node:test";

const { GrayboxAudio } = await import("../src/audio.ts");

class FakeAudioContext {
    currentTime = 0;
    state = "running";
    destination = {};
    oscillators = [];
    gains = [];
    compressors = [];

    createGain() {
        const gain = {
            gain: {
                value: 1,
                setValueAtTime(value) { this.value = value; },
                exponentialRampToValueAtTime(value) { this.value = value; },
                linearRampToValueAtTime(value) { this.value = value; },
                setTargetAtTime(value) { this.value = value; },
                cancelScheduledValues() {},
            },
            connect(destination) { this.destination = destination; },
        };
        this.gains.push(gain);
        return gain;
    }

    createOscillator() {
        const oscillator = {
            frequency: {
                value: 0,
                setValueAtTime(value) { this.value = value; },
                exponentialRampToValueAtTime(value) { this.value = value; },
            },
            connect(destination) { this.destination = destination; },
            start(time) { this.startTime = time; },
            stop(time) { this.stopTime = time; },
        };
        this.oscillators.push(oscillator);
        return oscillator;
    }

    createDynamicsCompressor() {
        const compressor = {
            threshold: { value: 0 },
            knee: { value: 0 },
            ratio: { value: 0 },
            attack: { value: 0 },
            release: { value: 0 },
            connect(destination) { this.destination = destination; },
        };
        this.compressors.push(compressor);
        return compressor;
    }

    resume() { this.state = "running"; return Promise.resolve(); }
}

test("procedural music schedules notes, gets more energetic by stage, and responds to events", () => {
    const originalWindow = globalThis.window;
    const context = new FakeAudioContext();
    globalThis.window = { AudioContext: class { constructor() { return context; } } };
    try {
        const audio = new GrayboxAudio();
        audio.startMusic(1);
        audio.updateMusic(1);
        const firstStageNotes = context.oscillators.length;
        assert.ok(firstStageNotes > 0);
        assert.equal(context.compressors.length, 1);
        assert.equal(context.compressors[0].destination, context.destination);
        assert.equal(context.gains[0].destination, context.compressors[0]);
        assert.deepEqual(
            [context.compressors[0].threshold.value, context.compressors[0].knee.value,
                context.compressors[0].ratio.value, context.compressors[0].attack.value,
                context.compressors[0].release.value],
            [-12, 6, 16, 0.003, 0.18]
        );

        context.currentTime = 0.3;
        audio.updateMusic(3);
        assert.ok(context.oscillators.length > firstStageNotes);
        const beforeAccent = context.oscillators.length;
        audio.accentMusic("wipeout");
        assert.ok(context.oscillators.length > beforeAccent);
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
    }
});

test("music follows mute state and stops scheduling after the run ends", () => {
    const originalWindow = globalThis.window;
    const context = new FakeAudioContext();
    globalThis.window = { AudioContext: class { constructor() { return context; } } };
    try {
        const audio = new GrayboxAudio();
        audio.startMusic(1);
        const musicGain = context.gains[0];
        assert.equal(musicGain.gain.value, 0.36);
        audio.setMuted(true);
        assert.equal(musicGain.gain.value, 0);
        audio.setMuted(false);
        assert.ok(musicGain.gain.value > 0);

        audio.stopMusic();
        const scheduled = context.oscillators.length;
        context.currentTime = 2;
        audio.updateMusic(3);
        assert.equal(context.oscillators.length, scheduled);
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
    }
});

test("starting muted still unlocks audio and routes effects through the shared compressor", () => {
    const originalWindow = globalThis.window;
    const context = new FakeAudioContext();
    context.state = "suspended";
    globalThis.window = { AudioContext: class { constructor() { return context; } } };
    try {
        const audio = new GrayboxAudio();
        audio.setMuted(true);
        audio.startMusic(2);

        assert.equal(context.state, "running");
        assert.equal(context.compressors.length, 1);
        assert.equal(context.gains[0].gain.value, 0);
        audio.setMuted(false);
        assert.equal(context.gains[0].gain.value, 0.36);

        audio.playHit(2);
        assert.equal(context.gains.at(-1).destination, context.compressors[0]);
        assert.equal(context.compressors.length, 1);
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
    }
});

test("menu and driving music use separate crossfaded buses and skip stale menu beats", () => {
    const originalWindow = globalThis.window;
    const context = new FakeAudioContext();
    globalThis.window = { AudioContext: class { constructor() { return context; } } };
    try {
        const audio = new GrayboxAudio();
        audio.startMenuMusic();
        const menuBus = context.gains.find((gain) => gain.destination === context.compressors[0]);
        assert.ok(menuBus);
        assert.equal(menuBus.gain.value, 0.4);
        assert.ok(context.gains.some((gain) => gain.destination === menuBus));

        const firstMenuBurstSize = context.oscillators.length;
        context.currentTime = 100;
        audio.updateMenuMusic();
        assert.ok(context.oscillators.length - firstMenuBurstSize <= 3);

        audio.startMusic(2);
        const musicBuses = context.gains.filter((gain) => gain.destination === context.compressors[0]);
        const gameBus = musicBuses.find((gain) => gain !== menuBus);
        assert.ok(gameBus);
        assert.equal(menuBus.gain.value, 0);
        assert.equal(gameBus.gain.value, 0.36);
        assert.ok(context.gains.some((gain) => gain.destination === gameBus));

        audio.setMuted(true);
        assert.equal(menuBus.gain.value, 0);
        assert.equal(gameBus.gain.value, 0);
        audio.setMuted(false);
        assert.equal(menuBus.gain.value, 0);
        assert.equal(gameBus.gain.value, 0.36);

        audio.startMenuMusic();
        assert.equal(gameBus.gain.value, 0);
        assert.equal(menuBus.gain.value, 0.4);
        const scheduled = context.oscillators.length;
        audio.stopMusic();
        audio.updateMenuMusic();
        assert.equal(context.oscillators.length, scheduled);
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
    }
});

test("routes near-miss and finish-warning cues through the shared dynamics compressor", () => {
    const originalWindow = globalThis.window;
    const context = new FakeAudioContext();
    globalThis.window = { AudioContext: class { constructor() { return context; } } };
    try {
        const audio = new GrayboxAudio();
        audio.startMusic(3);
        const beforeNearMiss = context.oscillators.length;
        audio.playNearMiss();
        audio.accentMusic("nearMiss");
        assert.equal(context.oscillators.length, beforeNearMiss + 2);
        audio.playFinishWarning();
        assert.equal(context.oscillators.length, beforeNearMiss + 3);
        assert.equal(context.gains.at(-1).destination, context.compressors[0]);
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
    }
});