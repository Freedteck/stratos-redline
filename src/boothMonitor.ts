import { VEHICLE_SPECS } from "./highwayGeometry.ts";
import {
    DAILY_RUNS_STORAGE_KEY,
    getDailyRuns,
    getLeaderboard,
    getLiveHeat,
    LEADERBOARD_STORAGE_KEY,
    LIVE_HEAT_STORAGE_KEY,
    MONITOR_LEADERBOARD_LIMIT,
    type LeaderboardEntry,
    type LiveHeatSnapshot,
} from "./leaderboard.ts";
import { createRacerAvatarDataUrl } from "./racerAvatar.ts";

interface BoothMonitorUI {
    root: HTMLElement | null;
    liveHeat: HTMLElement | null;
    dailyLeaderTag: HTMLElement;
    dailyLeaderAvatar: HTMLImageElement;
    dailyLeaderScore: HTMLElement;
    dailyLeaderStreak: HTMLElement;
    dailyLeaderLabel: HTMLElement;
    podium: HTMLElement | null;
    boardList: HTMLOListElement;
    recentRuns: HTMLElement | null;
    liveStatus: HTMLElement;
}

function isToday(timestamp: number, now: Date): boolean {
    return new Date(timestamp).toDateString() === now.toDateString();
}

function createCell(documentRef: Document, className: string, text: string): HTMLSpanElement {
    const cell = documentRef.createElement("span");
    cell.className = className;
    cell.textContent = text;
    return cell;
}

function pickDailyLeader(
    entries: LeaderboardEntry[],
    dailyRuns: LeaderboardEntry[],
    now: Date
): LeaderboardEntry | undefined {
    const seen = new Set<string>();
    const candidates: LeaderboardEntry[] = [];
    for (const item of [...entries, ...dailyRuns]) {
        if (!item.id.startsWith("seed-") && isToday(item.createdAt, now) && !seen.has(item.id)) {
            seen.add(item.id);
            candidates.push(item);
        }
    }
    candidates.sort((a, b) =>
        b.score - a.score ||
        b.maxStreak - a.maxStreak ||
        a.createdAt - b.createdAt ||
        a.id.localeCompare(b.id)
    );
    return candidates[0];
}

function renderPodium(
    podiumEl: HTMLElement,
    documentRef: Document,
    entries: LeaderboardEntry[],
    dailyLeaderId: string | undefined
): void {
    const topThree = entries.slice(0, 3);
    if (topThree.length === 0) {
        const empty = documentRef.createElement("div");
        empty.className = "podium-empty";
        empty.textContent = "PODIUM OPEN · SET THE PACE";
        podiumEl.replaceChildren(empty);
        return;
    }
    const cards = topThree.map((entry, index) => {
        const card = documentRef.createElement("article");
        const rank = index + 1;
        card.className = `podium-card podium-rank-${rank}${entry.id === dailyLeaderId ? " is-daily-leader" : ""}`;
        card.dataset.entryId = entry.id;
        const badge = createCell(documentRef, "podium-rank", `#${rank}`);
        const avatar = documentRef.createElement("img");
        avatar.className = "podium-avatar";
        avatar.alt = "";
        avatar.src = createRacerAvatarDataUrl(entry.tag);
        const tag = createCell(documentRef, "podium-tag", entry.tag);
        const score = createCell(documentRef, "podium-score", String(entry.score));
        const streak = createCell(documentRef, "podium-streak", `${entry.maxStreak}x STREAK`);
        card.append(badge, avatar, tag, score, streak);
        return card;
    });
    podiumEl.replaceChildren(...cards);
}

const RECENT_RUNS_LIMIT = 24;

function createRecentRunChip(
    documentRef: Document,
    entry: LeaderboardEntry,
    isClone: boolean
): HTMLSpanElement {
    const chip = documentRef.createElement("span");
    chip.className = isClone ? "recent-run-chip is-clone" : "recent-run-chip";
    if (isClone) {
        chip.setAttribute?.("aria-hidden", "true");
    } else {
        chip.dataset.entryId = entry.id;
    }
    const avatar = documentRef.createElement("img");
    avatar.className = "recent-run-avatar";
    avatar.alt = "";
    avatar.src = createRacerAvatarDataUrl(entry.tag);
    const label = createCell(documentRef, "recent-run-text", `${entry.tag} · ${entry.score} (${entry.maxStreak}x)`);
    chip.append(avatar, label);
    return chip;
}

function renderRecentRuns(
    recentEl: HTMLElement,
    documentRef: Document,
    dailyRuns: LeaderboardEntry[]
): void {
    const recent = [...dailyRuns]
        .filter((item) => !item.id.startsWith("seed-"))
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, RECENT_RUNS_LIMIT);
    if (recent.length === 0) {
        const empty = createCell(documentRef, "recent-empty", "AWAITING FIRST LIVE BOOTH FINISH TODAY");
        recentEl.replaceChildren(empty);
        return;
    }
    const track = documentRef.createElement("div");
    const shouldMarquee = recent.length >= 2;
    track.className = shouldMarquee ? "recent-runs-track is-marquee" : "recent-runs-track";
    if (shouldMarquee && track.style?.setProperty) {
        const durationSec = Math.max(14, Math.round(recent.length * 3.6));
        track.style.setProperty("--ticker-duration", `${durationSec}s`);
    }
    const primaryChips = recent.map((entry) => createRecentRunChip(documentRef, entry, false));
    if (shouldMarquee) {
        const cloneChips = recent.map((entry) => createRecentRunChip(documentRef, entry, true));
        track.append(...primaryChips, ...cloneChips);
    } else {
        track.append(...primaryChips);
    }
    recentEl.replaceChildren(track);
}

function formatLiveHeatHeadline(liveHeat: LiveHeatSnapshot): string {
    if (liveHeat.status === "countdown" || liveHeat.phase === "countdown") {
        return "GRID LAUNCH · 3 · 2 · 1";
    }
    if (liveHeat.status === "wiped") {
        return liveHeat.eventPoints > 0 ? `STACK LOST · -${liveHeat.eventPoints}` : "ROADBLOCK WIPEOUT";
    }
    if (liveHeat.status === "banked" && liveHeat.eventPoints > 0) {
        return `BANKED +${liveHeat.eventPoints} TO VAULT`;
    }
    if (liveHeat.status === "bank-or-bust" && liveHeat.pendingPoints > 0) {
        return `${liveHeat.multiplier}x · ${liveHeat.pendingPoints} UNBANKED · BANK OR BUST`;
    }
    if (liveHeat.pendingPoints > 0) {
        return `${liveHeat.multiplier}x · ${liveHeat.pendingPoints} UNBANKED`;
    }
    return "VAULT SAFE · BUILDING STACK";
}

function renderLiveHeat(
    liveHeatEl: HTMLElement,
    rootEl: HTMLElement | null,
    documentRef: Document,
    liveHeat: LiveHeatSnapshot | null
): void {
    if (!liveHeat) {
        liveHeatEl.hidden = true;
        if (liveHeatEl.dataset) delete liveHeatEl.dataset.status;
        if (rootEl?.dataset) rootEl.dataset.liveHeat = "idle";
        liveHeatEl.replaceChildren();
        return;
    }

    liveHeatEl.hidden = false;
    if (liveHeatEl.dataset) {
        liveHeatEl.dataset.status = liveHeat.status;
    }
    if (rootEl?.dataset) {
        rootEl.dataset.liveHeat = "active";
    }

    const driver = documentRef.createElement("div");
    driver.className = "live-heat-driver";
    const avatar = documentRef.createElement("img");
    avatar.className = "live-heat-avatar";
    avatar.alt = "";
    avatar.src = createRacerAvatarDataUrl(liveHeat.tag);

    const meta = documentRef.createElement("div");
    meta.className = "live-heat-meta";
    const eyebrow = createCell(documentRef, "live-heat-eyebrow", `LIVE ON CABINET · STAGE ${liveHeat.stage}/3`);

    const tagRow = documentRef.createElement("div");
    tagRow.className = "live-heat-tag-row";
    const tag = documentRef.createElement("strong");
    tag.className = "live-heat-tag";
    tag.textContent = liveHeat.tag;
    const vehicle = createCell(documentRef, "live-heat-vehicle", VEHICLE_SPECS[liveHeat.vehicle].label);
    tagRow.append(tag, vehicle);
    meta.append(eyebrow, tagRow);
    driver.append(avatar, meta);

    const callout = documentRef.createElement("div");
    callout.className = "live-heat-callout";
    const stack = documentRef.createElement("strong");
    stack.className = "live-heat-stack";
    stack.textContent = formatLiveHeatHeadline(liveHeat);

    const telemetry = createCell(
        documentRef,
        "live-heat-telemetry",
        `VAULT ${liveHeat.totalScore} · ${Math.ceil(liveHeat.timeRemaining)}s LEFT`
    );
    callout.append(stack, telemetry);

    liveHeatEl.replaceChildren(driver, callout);
}

function renderEntries(
    ui: BoothMonitorUI,
    documentRef: Document,
    entries: LeaderboardEntry[],
    dailyRuns: LeaderboardEntry[],
    liveHeat: LiveHeatSnapshot | null,
    now: Date
): void {
    if (ui.liveHeat) {
        renderLiveHeat(ui.liveHeat, ui.root, documentRef, liveHeat);
    }
    const dailyLeader = pickDailyLeader(entries, dailyRuns, now);
    ui.dailyLeaderTag.textContent = dailyLeader?.tag ?? "-";
    ui.dailyLeaderAvatar.hidden = !dailyLeader;
    if (dailyLeader) ui.dailyLeaderAvatar.src = createRacerAvatarDataUrl(dailyLeader.tag);
    ui.dailyLeaderScore.textContent = dailyLeader ? String(dailyLeader.score) : "0";
    ui.dailyLeaderStreak.textContent = dailyLeader ? `${dailyLeader.maxStreak}x STREAK` : "NO RUNS LOGGED TODAY";
    ui.dailyLeaderLabel.textContent = dailyLeader ? "TODAY'S FASTEST DRIVER" : "DAILY LEADER · AWAITS A NEW RUN";

    if (ui.podium) {
        renderPodium(ui.podium, documentRef, entries, dailyLeader?.id);
    }
    if (ui.recentRuns) {
        renderRecentRuns(ui.recentRuns, documentRef, dailyRuns);
    }

    const startIndex = ui.podium ? 3 : 0;
    const listEntries = entries.slice(startIndex);
    const rows = listEntries.map((entry, offset) => {
        const index = startIndex + offset;
        const row = documentRef.createElement("li");
        row.className = index === 0
            ? "monitor-row is-top-run"
            : entry.id === dailyLeader?.id
                ? "monitor-row is-daily-leader"
                : "monitor-row";
        row.dataset.entryId = entry.id;
        const player = createCell(documentRef, "monitor-tag", "");
        const avatar = documentRef.createElement("img");
        avatar.className = "monitor-avatar";
        avatar.alt = "";
        avatar.src = createRacerAvatarDataUrl(entry.tag);
        const name = createCell(documentRef, "monitor-tag-name", entry.tag);
        player.append(avatar, name);
        row.append(
            createCell(documentRef, "monitor-rank", `#${index + 1}`),
            player,
            createCell(documentRef, "monitor-streak", `${entry.maxStreak}x`),
            createCell(documentRef, "monitor-score", String(entry.score))
        );
        return row;
    });

    if (rows.length === 0) {
        const empty = documentRef.createElement("li");
        empty.className = "monitor-empty";
        empty.textContent = entries.length > 0 ? "TOP 3 PODIUM LOCKED · CHALLENGERS NEEDED" : "READY FOR THE FIRST RUN";
        rows.push(empty);
    }
    ui.boardList.replaceChildren(...rows);
}

export function mountBoothMonitor(documentRef: Document = document, windowRef: Window = window): () => void {
    const root = documentRef.getElementById("boothMonitor");
    if (root) root.hidden = false;
    const ui: BoothMonitorUI = {
        root,
        liveHeat: documentRef.getElementById("boothLiveHeat"),
        dailyLeaderTag: documentRef.getElementById("dailyLeaderTag")!,
        dailyLeaderAvatar: documentRef.getElementById("dailyLeaderAvatar") as HTMLImageElement,
        dailyLeaderScore: documentRef.getElementById("dailyLeaderScore")!,
        dailyLeaderStreak: documentRef.getElementById("dailyLeaderStreak")!,
        dailyLeaderLabel: documentRef.getElementById("dailyLeaderLabel")!,
        podium: documentRef.getElementById("boothPodium"),
        boardList: documentRef.getElementById("boothBoardList") as HTMLOListElement,
        recentRuns: documentRef.getElementById("boothRecentRuns"),
        liveStatus: documentRef.getElementById("boothBoardStatus")!,
    };
    let lastSnapshot = "";

    const refresh = () => {
        const now = new Date();
        const entries = getLeaderboard(MONITOR_LEADERBOARD_LIMIT);
        const dailyRuns = getDailyRuns(now);
        const liveHeat = getLiveHeat(now.getTime());
        const snapshot = `${now.toDateString()}:${JSON.stringify(entries)}:${JSON.stringify(dailyRuns)}:${JSON.stringify(liveHeat)}`;
        if (snapshot === lastSnapshot) return;
        lastSnapshot = snapshot;
        renderEntries(ui, documentRef, entries, dailyRuns, liveHeat, now);
        ui.liveStatus.textContent = liveHeat
            ? `LIVE HEAT IN PROGRESS · ${liveHeat.tag}`
            : `LOCAL LIVE BOARD · UPDATED ${now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
    };
    const onStorage = (event: StorageEvent) => {
        if (
            event.key === LEADERBOARD_STORAGE_KEY ||
            event.key === DAILY_RUNS_STORAGE_KEY ||
            event.key === LIVE_HEAT_STORAGE_KEY ||
            event.key === null
        ) {
            refresh();
        }
    };

    refresh();
    windowRef.addEventListener("storage", onStorage);
    windowRef.addEventListener("focus", refresh);
    const intervalId = windowRef.setInterval(refresh, 1000);

    return () => {
        windowRef.removeEventListener("storage", onStorage);
        windowRef.removeEventListener("focus", refresh);
        windowRef.clearInterval(intervalId);
    };
}
