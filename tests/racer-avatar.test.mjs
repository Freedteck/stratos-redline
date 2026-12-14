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

const { createRacerAvatarDataUrl, createRacerAvatarSvg } = await import("../src/racerAvatar.ts");

test("racer emblems are deterministic, name-specific offline SVGs", () => {
    const first = createRacerAvatarSvg("APEX-7");
    assert.equal(first, createRacerAvatarSvg("APEX-7"));
    assert.notEqual(first, createRacerAvatarSvg("N0VA"));
    assert.match(first, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.doesNotMatch(first, /<image\b|\bhref=/i);

    const dataUrl = createRacerAvatarDataUrl("APEX-7");
    assert.match(dataUrl, /^data:image\/svg\+xml,/);
    assert.equal(decodeURIComponent(dataUrl.slice(dataUrl.indexOf(",") + 1)), first);
});