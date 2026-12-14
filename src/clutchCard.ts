import { computeArchetype, type RunStats } from "./archetype";
import { sanitizeRacerName } from "./leaderboard";
import { renderRacerAvatar } from "./racerAvatar";

export const CLUTCH_CARD_WIDTH = 800;
export const CLUTCH_CARD_HEIGHT = 420;

export interface ClutchCardRarity {
    title: "ROOKIE" | "CIRCUIT" | "APEX" | "OVERDRIVE";
    accent: string;
    palette: string[];
}

export function computeCardRarity(stats: RunStats): ClutchCardRarity {
    if (stats.totalScore >= 10000 && stats.maxStreak >= 12) {
        return { title: "OVERDRIVE", accent: "#70f3d0", palette: ["#ff4fd8", "#70f3d0", "#fff0a8", "#8e7bff"] };
    }
    if (stats.totalScore >= 5000 && stats.maxStreak >= 8) {
        return { title: "APEX", accent: "#ffd166", palette: ["#8465e8", "#fff0a8", "#f39b45"] };
    }
    if (stats.totalScore >= 1500 && stats.maxStreak >= 4) {
        return { title: "CIRCUIT", accent: "#73ddff", palette: ["#087fb7", "#d8fbff", "#3978e8"] };
    }
    return { title: "ROOKIE", accent: "#c2d0df", palette: ["#53677f", "#e4edf5", "#8296ad"] };
}

export function getClutchRunCode(stats: RunStats): string {
    const identity = [stats.totalScore, stats.unbankedLost, stats.maxStreak, stats.hits, stats.chokes, stats.cashOuts].join(":");
    let hash = 2166136261;
    for (let index = 0; index < identity.length; index++) {
        hash ^= identity.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return `RUN #${(hash >>> 0) % 1000}`.replace(/#(\d+)$/, (_, value: string) => `#${value.padStart(3, "0")}`);
}

function sanitizeTag(tag: string | undefined): string {
    return sanitizeRacerName(tag) || "RACER";
}

export function renderClutchCard(
    ctx: CanvasRenderingContext2D,
    stats: RunStats,
    tag?: string
): void {
    const archetype = computeArchetype(stats);
    const rarity = computeCardRarity(stats);
    const accuracy = Math.round(stats.hits / Math.max(1, stats.hits + stats.chokes) * 100);
    const playerTag = sanitizeTag(tag);

    const background = ctx.createLinearGradient(0, 0, CLUTCH_CARD_WIDTH, CLUTCH_CARD_HEIGHT);
    background.addColorStop(0, "#081322");
    background.addColorStop(0.52, "#10243a");
    background.addColorStop(1, "#07101d");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, CLUTCH_CARD_WIDTH, CLUTCH_CARD_HEIGHT);
    const detailWash = ctx.createLinearGradient(500, 0, 800, CLUTCH_CARD_HEIGHT);
    detailWash.addColorStop(0, `${rarity.palette[0]}40`);
    detailWash.addColorStop(0.5, "#112841");
    detailWash.addColorStop(1, "#0b1727");
    ctx.fillStyle = detailWash;
    ctx.fillRect(500, 0, 300, CLUTCH_CARD_HEIGHT);

    const border = ctx.createLinearGradient(0, 0, CLUTCH_CARD_WIDTH, CLUTCH_CARD_HEIGHT);
    rarity.palette.forEach((color, index) => border.addColorStop(index / (rarity.palette.length - 1), color));
    ctx.save();
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    ctx.shadowColor = rarity.accent;
    ctx.shadowBlur = 16;
    ctx.strokeRect(8, 8, 784, 404);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
    ctx.lineWidth = 1;
    ctx.strokeRect(19, 19, 762, 382);
    ctx.restore();

    const sheen = ctx.createLinearGradient(0, 0, 430, 250);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.13)");
    sheen.addColorStop(0.24, "rgba(255, 255, 255, 0.035)");
    sheen.addColorStop(0.55, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(20, 20, 760, 210);
    ctx.fillStyle = rarity.accent;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(20, 20, 7, 380);
    ctx.globalAlpha = 0.36;
    for (let index = 0; index < 7; index++) ctx.fillRect(514 + index * 40, 116, 1, 246);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
    ctx.fillRect(48, 94, 704, 1);
    ctx.fillRect(48, 366, 704, 1);

    const monoFont = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 22px ${monoFont}`;
    ctx.shadowColor = rarity.accent;
    ctx.shadowBlur = 12;
    ctx.fillText("SKYLINE CLUTCH", 48, 55);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#9fb2c8";
    ctx.font = `700 11px ${monoFont}`;
    ctx.fillText("COLLECTOR DROP  /  END OF RUN", 48, 76);

    const rarityBadge = ctx.createLinearGradient(524, 0, 756, 0);
    rarityBadge.addColorStop(0, `${rarity.palette[0]}aa`);
    rarityBadge.addColorStop(0.52, `${rarity.palette[1]}66`);
    rarityBadge.addColorStop(1, `${rarity.palette[rarity.palette.length - 1]}aa`);
    ctx.fillStyle = rarityBadge;
    ctx.fillRect(524, 35, 228, 39);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(524, 35, 228, 39);
    ctx.fillStyle = "#06111e";
    ctx.font = `900 10px ${monoFont}`;
    ctx.fillText("RARITY", 538, 51);
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 17px ${monoFont}`;
    ctx.fillText(rarity.title, 538, 67);

    renderRacerAvatar(ctx, playerTag, 55, 119, 82);
    ctx.fillStyle = "#9fb2c8";
    ctx.font = `800 11px ${monoFont}`;
    ctx.fillText("RACER / DRIVER ID", 154, 134);
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 39px ${monoFont}`;
    ctx.fillText(playerTag, 154, 178, 350);

    ctx.fillStyle = rarity.accent;
    ctx.font = `900 24px ${monoFont}`;
    ctx.fillText(archetype.title, 58, 227);
    ctx.fillStyle = "#c6d3e2";
    ctx.font = `500 15px ${monoFont}`;
    ctx.fillText(archetype.subtitle, 58, 254, 405);

    ctx.fillStyle = "#7f94ac";
    ctx.font = `800 12px ${monoFont}`;
    ctx.fillText("FINAL SCORE", 58, 302);
    ctx.fillStyle = "#ffffff";
    const score = String(stats.totalScore);
    ctx.font = `900 ${Math.min(48, 370 / (score.length * 0.66))}px ${monoFont}`;
    ctx.fillText(score, 58, 354);

    const metrics = [
        ["BEST STREAK", String(stats.maxStreak)],
        ["CASH-OUTS", String(stats.cashOuts)],
        ["ACCURACY", `${accuracy}%`],
        ["UNBANKED LOST", String(stats.unbankedLost)],
    ];
    metrics.forEach(([label, value], index) => {
        const x = 526 + (index % 2) * 119;
        const y = 158 + Math.floor(index / 2) * 105;
        ctx.fillStyle = "#7f94ac";
        ctx.font = `800 10px ${monoFont}`;
        ctx.fillText(label, x, y);
        ctx.fillStyle = "#ffffff";
        ctx.font = `900 23px ${monoFont}`;
        ctx.fillText(value, x, y + 34);
        ctx.fillStyle = rarity.accent;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(x, y + 47, 62, 2);
        ctx.globalAlpha = 1;
    });

    ctx.fillStyle = "#8296ad";
    ctx.font = `500 11px ${monoFont}`;
    ctx.fillText("BANK SMART. STAY CLUTCH.", 58, 390);
    ctx.fillStyle = rarity.accent;
    ctx.font = `900 14px ${monoFont}`;
    ctx.fillText(getClutchRunCode(stats), 526, 390);
    ctx.fillStyle = "#dff7ff";
    ctx.font = `800 9px ${monoFont}`;
    ctx.fillText("EDITION / RUN CODE", 526, 405);
}

export interface ClutchCardShareNavigator {
    share?: (data: ShareData) => Promise<void>;
    canShare?: (data: ShareData) => boolean;
    clipboard?: Pick<Clipboard, "writeText">;
}

export type ClutchCardShareResult =
    | { status: "shared" }
    | { status: "cancelled" }
    | { status: "fallback"; copied: boolean };

function createCardCanvas(stats: RunStats, tag: string | undefined, documentRef: Document): HTMLCanvasElement {
    const canvas = documentRef.createElement("canvas");
    canvas.width = CLUTCH_CARD_WIDTH;
    canvas.height = CLUTCH_CARD_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not initialize Clutch Card canvas context.");
    renderClutchCard(ctx, stats, tag);
    return canvas;
}

function triggerDownload(canvas: HTMLCanvasElement, documentRef: Document): void {
    const link = documentRef.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = "skyline-clutch-card.png";
    link.style.display = "none";
    documentRef.body.append(link);
    try {
        link.click();
    } finally {
        link.remove();
    }
}

export function createClutchCardCaption(stats: RunStats, tag?: string): string {
    const playerTag = sanitizeTag(tag);
    const archetype = computeArchetype(stats);
    const rarity = computeCardRarity(stats);
    return `SKYLINE CLUTCH · ${playerTag} scored ${stats.totalScore} · ${rarity.title} · ${archetype.title} · ${getClutchRunCode(stats)} · best streak ${stats.maxStreak} · ${stats.cashOuts} cash-outs`;
}

export function downloadClutchCard(
    stats: RunStats,
    tag?: string,
    documentRef: Document = document
): void {
    triggerDownload(createCardCanvas(stats, tag, documentRef), documentRef);
}

export async function shareClutchCard(
    stats: RunStats,
    tag?: string,
    documentRef: Document = document,
    navigatorRef: ClutchCardShareNavigator = navigator
): Promise<ClutchCardShareResult> {
    const canvas = createCardCanvas(stats, tag, documentRef);
    const text = createClutchCardCaption(stats, tag);
    const FileConstructor = (documentRef.defaultView as (Window & typeof globalThis) | null)?.File ?? globalThis.File;

    if (navigatorRef.share && FileConstructor) {
        let dataUrl: string | null = null;
        try {
            dataUrl = canvas.toDataURL("image/png");
        } catch {
            dataUrl = null;
        }
        if (dataUrl) {
            const encoded = dataUrl.slice(dataUrl.indexOf(",") + 1);
            const binary = atob(encoded);
            const bytes = new Uint8Array(binary.length);
            for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
            const blob = new Blob([bytes], { type: "image/png" });
            const file = new FileConstructor([blob], "skyline-clutch-card.png", { type: "image/png" });
            const data: ShareData = { files: [file], title: "SKYLINE CLUTCH", text };
            if (!navigatorRef.canShare || navigatorRef.canShare(data)) {
                try {
                    const sharePromise = navigatorRef.share(data);
                    await sharePromise;
                    return { status: "shared" };
                } catch (error) {
                    if (error && typeof error === "object" && "name" in error && error.name === "AbortError") {
                        return { status: "cancelled" };
                    }
                }
            }
        }
    }

    triggerDownload(canvas, documentRef);
    let copied = false;
    try {
        await navigatorRef.clipboard?.writeText(text);
        copied = Boolean(navigatorRef.clipboard);
    } catch {
        copied = false;
    }
    return { status: "fallback", copied };
}