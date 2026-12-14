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
    assert.equal(button.title, "Mute audio");

    syncAudioToggle(button, true);
    assert.equal(attributes.get("aria-label"), "Unmute audio");
    assert.equal(attributes.get("aria-pressed"), "true");
    assert.equal(button.title, "Unmute audio");
});

test("mute control has inline active and slashed speaker icons", async () => {
    const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
    assert.match(html, /id="muteBtn"[^>]*aria-label="Mute audio"[^>]*title="Mute audio"[^>]*aria-pressed="false"/);
    assert.match(html, /<g class="sound-icon">[\s\S]*?<\/g>/);
    assert.match(html, /<g class="muted-icon">[\s\S]*?<\/g>/);
    assert.match(html, /#muteBtn\[aria-pressed="true"\] \.sound-icon/);
    assert.match(html, /#muteBtn\[aria-pressed="true"\] \.muted-icon/);
});