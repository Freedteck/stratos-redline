export function syncAudioToggle(button: HTMLButtonElement, muted: boolean): void {
    const label = muted ? "Unmute audio" : "Mute audio";
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(muted));
    button.title = label;
}