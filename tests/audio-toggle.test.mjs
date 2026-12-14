import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const { syncAudioToggle } = await import("../src/audioToggle.ts");

test("audio toggle reflects mute state in its accessible name, title, and pressed state", () => {
    const attributes = new Map();
    const button = {
        title: "",
        setAttribute(name, value) { attributes.set(name, value); },
    };

    syncAudioToggle(button, false);
    assert.equal(attributes.get("aria-label"), "Mute audio");
    assert.equal(attributes.get("aria-pressed"), "false");
    assert.equal(attributes.get("data-audio-state"), "active");
    assert.equal(button.title, "Mute audio");

    syncAudioToggle(button, false, true);
    assert.equal(attributes.get("aria-label"), "Click for sound");
    assert.equal(attributes.get("aria-pressed"), "false");
    assert.equal(attributes.get("data-audio-state"), "suspended");
    assert.equal(button.title, "Click anywhere for sound");

    syncAudioToggle(button, true);
    assert.equal(attributes.get("aria-label"), "Unmute audio");
    assert.equal(attributes.get("aria-pressed"), "true");
    assert.equal(attributes.get("data-audio-state"), "muted");
    assert.equal(button.title, "Unmute audio");
});

test("mute control has inline active and slashed speaker icons plus click-for-sound hint", async () => {
    const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
    const css = await readFile(new URL("../src/cabinet.css", import.meta.url), "utf8");
    assert.match(html, /id="muteBtn"[^>]*aria-pressed="false"[^>]*aria-label="Mute audio"[^>]*title="Mute audio"/);
    assert.match(html, /<svg class="sound-icon"[\s\S]*?<\/svg>/);
    assert.match(html, /<svg class="muted-icon"[\s\S]*?<\/svg>/);
    assert.match(html, /CLICK FOR SOUND/);
    assert.match(css, /#muteBtn\[aria-pressed="true"\] \.sound-icon/);
    assert.match(css, /#muteBtn\[aria-pressed="true"\] \.muted-icon/);
    assert.match(css, /#muteBtn\[data-audio-state="suspended"\] \.audio-unlock-hint/);
});