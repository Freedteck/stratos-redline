import { computeArchetype, type RunStats } from "./archetype";
import { VEHICLE_SPECS, type VehicleType } from "./highwayGeometry";
import { sanitizeRacerName } from "./leaderboard";
import { renderRacerAvatar } from "./racerAvatar";

export const COLLECTOR_CARD_WIDTH = 800;
export const COLLECTOR_CARD_HEIGHT = 420;

export interface CollectorCardRarity {
    title: "ROOKIE" | "CIRCUIT" | "APEX" | "OVERDRIVE";
    accent: string;
    palette: string[];
}

export function computeCardRarity(stats: RunStats): CollectorCardRarity {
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

export function getCollectorRunCode(stats: RunStats): string {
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

function findLoadedLogo(srcSuffix: string): HTMLImageElement | null {
    if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") {
        return null;
    }
    const imgs = document.querySelectorAll("img");
    for (let i = 0; i < imgs.length; i++) {
        const img = imgs[i] as HTMLImageElement;
        const src = img.getAttribute?.("src") ?? img.src ?? "";
        if (src.includes(srcSuffix) && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
            return img;
        }
    }
    return null;
}

function drawSupercarWatermark(ctx: CanvasRenderingContext2D, accent: string): void {
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(528, 336);
    ctx.lineTo(564, 306);
    ctx.lineTo(632, 294);
    ctx.lineTo(712, 300);
    ctx.lineTo(758, 326);
    ctx.lineTo(766, 344);
    ctx.lineTo(520, 344);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function drawSuperbikeWatermark(ctx: CanvasRenderingContext2D, accent: string): void {
    ctx.save();
    ctx.globalAlpha = 0.09;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(548, 342);
    ctx.lineTo(576, 312);
    ctx.lineTo(616, 304);
    ctx.lineTo(646, 286);
    ctx.lineTo(682, 286);
    ctx.lineTo(726, 308);
    ctx.lineTo(756, 334);
    ctx.lineTo(740, 346);
    ctx.lineTo(698, 346);
    ctx.lineTo(682, 332);
    ctx.lineTo(612, 334);
    ctx.lineTo(594, 346);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

export function renderCollectorCard(
    ctx: CanvasRenderingContext2D,
    stats: RunStats,
    tag?: string,
    vehicle: VehicleType = "car"
): void {
    const archetype = computeArchetype(stats);
    const rarity = computeCardRarity(stats);
    const vehicleLabel = VEHICLE_SPECS[vehicle].label;
    const accuracy = Math.round(stats.hits / Math.max(1, stats.hits + stats.chokes) * 100);
    const playerTag = sanitizeTag(tag);

    const background = ctx.createLinearGradient(0, 0, COLLECTOR_CARD_WIDTH, COLLECTOR_CARD_HEIGHT);
    background.addColorStop(0, "#06101e");
    background.addColorStop(0.52, "#0f2339");
    background.addColorStop(1, "#050d18");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, COLLECTOR_CARD_WIDTH, COLLECTOR_CARD_HEIGHT);
    const detailWash = ctx.createLinearGradient(500, 0, 800, COLLECTOR_CARD_HEIGHT);
    detailWash.addColorStop(0, `${rarity.palette[0]}40`);
    detailWash.addColorStop(0.5, "#112841");
    detailWash.addColorStop(1, "#0b1727");
    ctx.fillStyle = detailWash;
    ctx.fillRect(500, 0, 300, COLLECTOR_CARD_HEIGHT);

    const border = ctx.createLinearGradient(0, 0, COLLECTOR_CARD_WIDTH, COLLECTOR_CARD_HEIGHT);
    rarity.palette.forEach((color, index) => border.addColorStop(index / (rarity.palette.length - 1), color));
    ctx.save();
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    ctx.shadowColor = rarity.accent;
    ctx.shadowBlur = 16;
    ctx.strokeRect(8, 8, 784, 404);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
    ctx.lineWidth = 1;
    ctx.strokeRect(19, 19, 762, 382);
    ctx.restore();

    const sheen = ctx.createLinearGradient(0, 0, 440, 260);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.14)");
    sheen.addColorStop(0.24, "rgba(255, 255, 255, 0.04)");
    sheen.addColorStop(0.55, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(20, 20, 760, 210);

    // Diagonal holographic speed stripes
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = rarity.accent;
    for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        const x = 492 + i * 28;
        ctx.moveTo(x + 28, 20);
        ctx.lineTo(x + 38, 20);
        ctx.lineTo(x - 12, 366);
        ctx.lineTo(x - 22, 366);
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();

    if (vehicle === "bike") {
        drawSuperbikeWatermark(ctx, rarity.accent);
    } else {
        drawSupercarWatermark(ctx, rarity.accent);
    }

    ctx.fillStyle = rarity.accent;
    ctx.globalAlpha = 0.92;
    ctx.fillRect(20, 20, 7, 380);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.fillRect(48, 94, 704, 1);
    ctx.fillRect(48, 364, 704, 1);

    const displayFont = '"Russo One", "Barlow Condensed", Impact, sans-serif';
    const raceFont = '"Barlow Condensed", "Arial Narrow", sans-serif';
    const monoFont = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = "#ffffff";
    ctx.font = `400 26px ${displayFont}`;
    ctx.shadowColor = rarity.accent;
    ctx.shadowBlur = 12;
    ctx.fillText("STRATOS REDLINE", 48, 56);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#9fb2c8";
    ctx.font = `italic 800 12px ${raceFont}`;
    ctx.fillText("OFFICIAL BOOTH COLLECTOR CARD  //  RIDE THE REDLINE", 48, 78);

    const rarityBadge = ctx.createLinearGradient(524, 0, 756, 0);
    rarityBadge.addColorStop(0, `${rarity.palette[0]}aa`);
    rarityBadge.addColorStop(0.52, `${rarity.palette[1]}66`);
    rarityBadge.addColorStop(1, `${rarity.palette[rarity.palette.length - 1]}aa`);
    ctx.fillStyle = rarityBadge;
    ctx.fillRect(524, 34, 228, 42);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(524, 34, 228, 42);
    ctx.fillStyle = "#06111e";
    ctx.font = `800 10px ${monoFont}`;
    ctx.fillText("TIER / RARITY", 538, 50);
    ctx.fillStyle = "#ffffff";
    ctx.font = `400 18px ${displayFont}`;
    ctx.fillText(rarity.title, 538, 69);

    renderRacerAvatar(ctx, playerTag, 55, 118, 82);
    ctx.fillStyle = "#9fb2c8";
    ctx.font = `italic 800 12px ${raceFont}`;
    ctx.fillText("DRIVER CALLSIGN", 154, 134);
    ctx.fillStyle = "#ffffff";
    ctx.font = `400 34px ${displayFont}`;
    ctx.fillText(playerTag, 154, 173, 332);

    // Vehicle Class Badge
    ctx.fillStyle = "rgba(84, 212, 255, 0.16)";
    ctx.fillRect(154, 183, 154, 21);
    ctx.fillStyle = rarity.accent;
    ctx.fillRect(154, 183, 3, 21);
    ctx.fillStyle = "#dff7ff";
    ctx.font = `800 11px ${monoFont}`;
    ctx.fillText(vehicleLabel, 165, 197);

    ctx.fillStyle = rarity.accent;
    ctx.font = `italic 900 25px ${raceFont}`;
    ctx.fillText(archetype.title, 58, 236);
    ctx.fillStyle = "#c6d3e2";
    ctx.font = `600 16px ${raceFont}`;
    ctx.fillText(archetype.subtitle, 58, 259, 410);

    ctx.fillStyle = "#7f94ac";
    ctx.font = `italic 800 13px ${raceFont}`;
    ctx.fillText("VAULT FINAL SCORE", 58, 298);
    ctx.fillStyle = "#ffffff";
    const score = String(stats.totalScore);
    ctx.font = `400 ${Math.min(50, 370 / (score.length * 0.62))}px ${displayFont}`;
    ctx.fillText(score, 58, 349);

    const metrics = [
        ["BEST STREAK", String(stats.maxStreak)],
        ["CASH-OUTS", String(stats.cashOuts)],
        ["ACCURACY", `${accuracy}%`],
        ["UNBANKED LOST", String(stats.unbankedLost)],
    ];
    metrics.forEach(([label, value], index) => {
        const x = 526 + (index % 2) * 119;
        const y = 156 + Math.floor(index / 2) * 102;
        ctx.fillStyle = "#7f94ac";
        ctx.font = `italic 800 11px ${raceFont}`;
        ctx.fillText(label, x, y);
        ctx.fillStyle = "#ffffff";
        ctx.font = `400 24px ${displayFont}`;
        ctx.fillText(value, x, y + 32);
        ctx.fillStyle = rarity.accent;
        ctx.globalAlpha = 0.78;
        ctx.fillRect(x, y + 44, 62, 2);
        ctx.globalAlpha = 1;
    });

    // Sponsor logos (real local SVGs when loaded in browser, clean text fallback in headless Node)
    const jbLogo = findLoadedLogo("/logos/jetbrains.svg");
    const c9Logo = findLoadedLogo("/logos/cloud9.svg");
    if (typeof ctx.drawImage === "function" && jbLogo && c9Logo) {
        const logoH = 20;
        const jbW = logoH * (jbLogo.naturalWidth / jbLogo.naturalHeight);
        const c9W = logoH * (c9Logo.naturalWidth / c9Logo.naturalHeight);
        ctx.drawImage(jbLogo, 54, 373, jbW, logoH);
        ctx.fillStyle = "rgba(180, 214, 238, 0.55)";
        ctx.font = `800 11px ${monoFont}`;
        ctx.fillText("×", 54 + jbW + 8, 387);
        ctx.drawImage(c9Logo, 54 + jbW + 22, 373, c9W, logoH);
    } else {
        ctx.fillStyle = "#9fb8d0";
        ctx.font = `800 11px ${monoFont}`;
        ctx.fillText("JETBRAINS × CLOUD9  ·  RIDE THE REDLINE", 54, 389);
    }

    ctx.fillStyle = rarity.accent;
    ctx.font = `800 14px ${monoFont}`;
    ctx.fillText(getCollectorRunCode(stats), 526, 388);
    ctx.fillStyle = "#dff7ff";
    ctx.font = `700 9px ${monoFont}`;
    ctx.fillText("EDITION / RUN CODE", 526, 403);
}

export interface CollectorCardShareNavigator {
    share?: (data: ShareData) => Promise<void>;
    canShare?: (data: ShareData) => boolean;
    clipboard?: Pick<Clipboard, "writeText">;
}

export type CollectorCardShareResult =
    | { status: "shared" }
    | { status: "cancelled" }
    | { status: "fallback"; copied: boolean };

function createCardCanvas(
    stats: RunStats,
    tag: string | undefined,
    documentRef: Document,
    vehicle: VehicleType = "car"
): HTMLCanvasElement {
    const canvas = documentRef.createElement("canvas");
    canvas.width = COLLECTOR_CARD_WIDTH;
    canvas.height = COLLECTOR_CARD_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not initialize Collector Card canvas context.");
    renderCollectorCard(ctx, stats, tag, vehicle);
    return canvas;
}

function triggerDownload(canvas: HTMLCanvasElement, documentRef: Document): void {
    const link = documentRef.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = "stratos-redline-card.png";
    link.style.display = "none";
    documentRef.body.append(link);
    try {
        link.click();
    } finally {
        link.remove();
    }
}

export function createCollectorCardCaption(stats: RunStats, tag?: string, vehicle: VehicleType = "car"): string {
    const playerTag = sanitizeTag(tag);
    const archetype = computeArchetype(stats);
    const rarity = computeCardRarity(stats);
    const vehicleLabel = VEHICLE_SPECS[vehicle].label;
    return `STRATOS REDLINE · ${playerTag} (${vehicleLabel}) scored ${stats.totalScore} · ${rarity.title} · ${archetype.title} · ${getCollectorRunCode(stats)} · best streak ${stats.maxStreak} · ${stats.cashOuts} cash-outs`;
}

export function downloadCollectorCard(
    stats: RunStats,
    tag?: string,
    documentRef: Document = document,
    vehicle: VehicleType = "car"
): void {
    triggerDownload(createCardCanvas(stats, tag, documentRef, vehicle), documentRef);
}

export async function shareCollectorCard(
    stats: RunStats,
    tag?: string,
    documentRef: Document = document,
    navigatorRef: CollectorCardShareNavigator = navigator,
    vehicle: VehicleType = "car"
): Promise<CollectorCardShareResult> {
    const canvas = createCardCanvas(stats, tag, documentRef, vehicle);
    const text = createCollectorCardCaption(stats, tag, vehicle);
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
            const file = new FileConstructor([blob], "stratos-redline-card.png", { type: "image/png" });
            const data: ShareData = { files: [file], title: "STRATOS REDLINE", text };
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