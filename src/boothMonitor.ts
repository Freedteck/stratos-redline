import {
    DAILY_RUNS_STORAGE_KEY,
    getDailyRuns,
    getLeaderboard,
    LEADERBOARD_STORAGE_KEY,
    type LeaderboardEntry,
} from "./leaderboard.ts";
import { createRacerAvatarDataUrl } from "./racerAvatar.ts";

interface BoothMonitorUI {
    dailyLeaderTag: HTMLElement;
    dailyLeaderAvatar: HTMLImageElement;
    dailyLeaderScore: HTMLElement;
    dailyLeaderStreak: HTMLElement;
    dailyLeaderLabel: HTMLElement;
    boardList: HTMLOListElement;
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

function renderEntries(
    ui: BoothMonitorUI,
    documentRef: Document,
    entries: LeaderboardEntry[],
    dailyRuns: LeaderboardEntry[],
    now: Date
): void {
    const dailyLeader = pickDailyLeader(entries, dailyRuns, now);
    ui.dailyLeaderTag.textContent = dailyLeader?.tag ?? "—";
    ui.dailyLeaderAvatar.hidden = !dailyLeader;
    if (dailyLeader) ui.dailyLeaderAvatar.src = createRacerAvatarDataUrl(dailyLeader.tag);
    ui.dailyLeaderScore.textContent = dailyLeader ? String(dailyLeader.score) : "0";
    ui.dailyLeaderStreak.textContent = dailyLeader ? `${dailyLeader.maxStreak}x STREAK` : "NO RUNS LOGGED TODAY";
    ui.dailyLeaderLabel.textContent = dailyLeader ? "TODAY'S FASTEST DRIVER" : "DAILY LEADER · AWAITS A NEW RUN";

    const rows = entries.map((entry, index) => {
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
        empty.textContent = "READY FOR THE FIRST RUN";
        rows.push(empty);
    }
    ui.boardList.replaceChildren(...rows);
}

export function mountBoothMonitor(documentRef: Document = document, windowRef: Window = window): () => void {
    const root = documentRef.getElementById("boothMonitor");
    if (root) root.hidden = false;
    const ui: BoothMonitorUI = {
        dailyLeaderTag: documentRef.getElementById("dailyLeaderTag")!,
        dailyLeaderAvatar: documentRef.getElementById("dailyLeaderAvatar") as HTMLImageElement,
        dailyLeaderScore: documentRef.getElementById("dailyLeaderScore")!,
        dailyLeaderStreak: documentRef.getElementById("dailyLeaderStreak")!,
        dailyLeaderLabel: documentRef.getElementById("dailyLeaderLabel")!,
        boardList: documentRef.getElementById("boothBoardList") as HTMLOListElement,
        liveStatus: documentRef.getElementById("boothBoardStatus")!,
    };
    let lastSnapshot = "";

    const refresh = () => {
        const now = new Date();
        const entries = getLeaderboard();
        const dailyRuns = getDailyRuns(now);
        const snapshot = `${now.toDateString()}:${JSON.stringify(entries)}:${JSON.stringify(dailyRuns)}`;
        if (snapshot === lastSnapshot) return;
        lastSnapshot = snapshot;
        renderEntries(ui, documentRef, entries, dailyRuns, now);
        ui.liveStatus.textContent = `LOCAL LIVE BOARD · UPDATED ${now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
    };
    const onStorage = (event: StorageEvent) => {
        if (
            event.key === LEADERBOARD_STORAGE_KEY ||
            event.key === DAILY_RUNS_STORAGE_KEY ||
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
