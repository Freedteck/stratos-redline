export function syncAudioToggle(button: HTMLButtonElement, muted: boolean, suspended = false): void {
    const state = muted ? "muted" : suspended ? "suspended" : "active";
    const label = muted
        ? "Unmute audio"
        : suspended
            ? "Click for sound"
            : "Mute audio";
    const title = muted
        ? "Unmute audio"
        : suspended
            ? "Click anywhere for sound"
            : "Mute audio";
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(muted));
    button.setAttribute("data-audio-state", state);
    button.title = title;
}