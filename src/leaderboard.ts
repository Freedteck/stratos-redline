export interface LeaderboardEntry {
    id: string;
    tag: string;
    score: number;
    maxStreak: number;
    createdAt: number;
}

export const LEADERBOARD_STORAGE_KEY = "stratos_redline_leaderboard_v1";
export const DAILY_RUNS_STORAGE_KEY = "stratos_redline_daily_runs_v1";
export const RACER_COUNTER_STORAGE_KEY = "stratos_redline_racer_counter_v1";
export const LIVE_HEAT_STORAGE_KEY = "stratos_redline_live_heat_v1";

export type LiveHeatStatus = "countdown" | "safe" | "at-risk" | "bank-or-bust" | "banked" | "wiped";

export interface LiveHeatSnapshot {
    tag: string;
    vehicle: "car" | "bike";
    phase: "countdown" | "playing";
    stage: 1 | 2 | 3;
    totalScore: number;
    pendingPoints: number;
    multiplier: number;
    timeRemaining: number;
    status: LiveHeatStatus;
    eventPoints: number;
    updatedAt: number;
}
const LEGACY_LEADERBOARD_STORAGE_KEY = "skyline_clutch_leaderboard_v1";
const LEGACY_DAILY_RUNS_STORAGE_KEY = "skyline_clutch_daily_runs_v1";
const LEGACY_RACER_COUNTER_STORAGE_KEY = "skyline_clutch_racer_counter_v1";
export const IN_GAME_LEADERBOARD_LIMIT = 8;
export const MONITOR_LEADERBOARD_LIMIT = 12;
const MAX_STORED_ENTRIES = MONITOR_LEADERBOARD_LIMIT;
const MAX_DAILY_RUNS = 24;
const DAY_MS = 24 * 60 * 60 * 1000;
let callsignCounter = 0;

export function sanitizeRacerName(name: string | undefined): string {
    return (name ?? "").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 12);
}

function createSeedEntries(now = Date.now()): LeaderboardEntry[] {
    const seeds = [
        ["N0VA", 2480, 12],
        ["GRIDLOCK", 1890, 10],
        ["RUSH-C9", 1440, 8],
        ["SL1CK", 1060, 7],
        ["DR1FT", 760, 6],
        ["BOOST", 480, 5],
        ["VANTA", 240, 3],
        ["ZENITH", 80, 2],
    ] as const;
    return seeds.map(([tag, score, maxStreak], index) => ({
        id: `seed-${tag.toLowerCase()}`,
        tag,
        score,
        maxStreak,
        createdAt: now - (index + 2) * DAY_MS,
    }));
}

function sortEntries(entries: LeaderboardEntry[], limit = MAX_STORED_ENTRIES): LeaderboardEntry[] {
    return entries.sort((a, b) =>
        b.score - a.score ||
        b.maxStreak - a.maxStreak ||
        a.createdAt - b.createdAt ||
        a.id.localeCompare(b.id)
    ).slice(0, limit);
}

function parseEntries(raw: string | null, limit: number): LeaderboardEntry[] {
    if (!raw) {
        return [];
    }
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
            return [];
        }
        const validEntries = parsed.filter((item): item is LeaderboardEntry =>
            typeof item === "object" && item !== null &&
            typeof item.id === "string" && item.id.length > 0 &&
            typeof item.tag === "string" &&
            typeof item.score === "number" && Number.isFinite(item.score) &&
            typeof item.maxStreak === "number" && Number.isFinite(item.maxStreak) &&
            typeof item.createdAt === "number" && Number.isFinite(item.createdAt)
        ).map((entry) => ({
            id: entry.id,
            tag: sanitizeRacerName(entry.tag),
            score: Math.max(0, Math.floor(entry.score)),
            maxStreak: Math.max(0, Math.floor(entry.maxStreak)),
            createdAt: entry.createdAt,
        })).filter((entry) => entry.tag.length > 0);

        return sortEntries(validEntries, limit);
    } catch {
        return [];
    }
}

function getStorage(): Storage | null {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null;
    }
}

function makeId(): string {
    if (typeof globalThis.crypto?.randomUUID === "function") {
        return globalThis.crypto.randomUUID();
    }
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function readMigratedItem(storage: Storage, key: string, legacyKey: string): string | null {
    const current = storage.getItem(key);
    if (current !== null) {
        return current;
    }
    const legacy = storage.getItem(legacyKey);
    if (legacy !== null) {
        try {
            storage.setItem(key, legacy);
        } catch {
            // Keep reading legacy data even if persistence is unavailable.
        }
        return legacy;
    }
    return null;
}

export function getLeaderboard(limit = IN_GAME_LEADERBOARD_LIMIT): LeaderboardEntry[] {
    const safeLimit = Math.max(1, Math.min(MAX_STORED_ENTRIES, Math.floor(limit)));
    const storage = getStorage();
    if (!storage) {
        return createSeedEntries().slice(0, safeLimit);
    }

    try {
        const stored = readMigratedItem(storage, LEADERBOARD_STORAGE_KEY, LEGACY_LEADERBOARD_STORAGE_KEY);
        if (stored === null) {
            const seeded = createSeedEntries();
            try {
                storage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(seeded));
            } catch {
                // Keep the starter board visible even when persistence is unavailable.
            }
            return seeded.slice(0, safeLimit);
        }
        return parseEntries(stored, safeLimit);
    } catch {
        return [];
    }
}

export function getDailyRuns(now = new Date()): LeaderboardEntry[] {
    const storage = getStorage();
    if (!storage) {
        return [];
    }
    try {
        const todayKey = now.toDateString();
        const stored = readMigratedItem(storage, DAILY_RUNS_STORAGE_KEY, LEGACY_DAILY_RUNS_STORAGE_KEY);
        return parseEntries(stored, MAX_DAILY_RUNS)
            .filter((entry) => new Date(entry.createdAt).toDateString() === todayKey);
    } catch {
        return [];
    }
}

export function recordScore(
    score: number,
    maxStreak: number,
    tag?: string
): LeaderboardEntry {
    const playerName = sanitizeRacerName(tag) || allocateBoothCallsign();
    const nowMs = Date.now();
    const entry: LeaderboardEntry = {
        id: makeId(),
        tag: playerName,
        score: Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0,
        maxStreak: Number.isFinite(maxStreak) ? Math.max(0, Math.floor(maxStreak)) : 0,
        createdAt: nowMs,
    };
    const board = sortEntries([...getLeaderboard(MAX_STORED_ENTRIES), entry], MAX_STORED_ENTRIES);
    const storage = getStorage();
    if (!storage) {
        throw new Error("Local storage is unavailable.");
    }
    storage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(board));
    const dailyRuns = sortEntries([...getDailyRuns(new Date(nowMs)), entry], MAX_DAILY_RUNS);
    storage.setItem(DAILY_RUNS_STORAGE_KEY, JSON.stringify(dailyRuns));
    return entry;
}

export function updateScoreTag(id: string, name: string): LeaderboardEntry | null {
    const playerName = sanitizeRacerName(name);
    if (!playerName) {
        return null;
    }

    const storage = getStorage();
    if (!storage) {
        throw new Error("Local storage is unavailable.");
    }

    const entries = getLeaderboard(MAX_STORED_ENTRIES);
    const boardEntry = entries.find((item) => item.id === id);
    if (boardEntry) {
        boardEntry.tag = playerName;
        storage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(sortEntries(entries, MAX_STORED_ENTRIES)));
    }

    const dailyRuns = getDailyRuns();
    const dailyEntry = dailyRuns.find((item) => item.id === id);
    if (dailyEntry) {
        dailyEntry.tag = playerName;
        storage.setItem(DAILY_RUNS_STORAGE_KEY, JSON.stringify(sortEntries(dailyRuns, MAX_DAILY_RUNS)));
    }

    return boardEntry ?? dailyEntry ?? null;
}

export function allocateBoothCallsign(): string {
    const storage = getStorage();
    const entries = [...getLeaderboard(MAX_STORED_ENTRIES), ...getDailyRuns()];
    let storedCounter = 0;
    try {
        const stored = storage ? readMigratedItem(storage, RACER_COUNTER_STORAGE_KEY, LEGACY_RACER_COUNTER_STORAGE_KEY) : null;
        storedCounter = stored ? Math.max(0, Number.parseInt(stored, 10) || 0) : 0;
    } catch {
        storedCounter = 0;
    }

    const highestOnBoard = entries.reduce((highest, entry) => {
        const match = /^RACER-(\d+)$/i.exec(entry.tag);
        return match ? Math.max(highest, Number.parseInt(match[1], 10)) : highest;
    }, 0);
    const usedNames = new Set(entries.map((entry) => sanitizeRacerName(entry.tag)));
    callsignCounter = Math.max(callsignCounter, storedCounter, highestOnBoard);

    let callsign: string;
    do {
        callsignCounter += 1;
        callsign = `RACER-${String(callsignCounter).padStart(2, "0")}`;
    } while (usedNames.has(callsign));

    try {
        storage?.setItem(RACER_COUNTER_STORAGE_KEY, String(callsignCounter));
    } catch {
        // The in-memory counter still prevents duplicates for this page session.
    }
    return callsign;
}

export function clearLeaderboard(): void {
    const storage = getStorage();
    if (!storage) {
        throw new Error("Local storage is unavailable.");
    }
    storage.setItem(LEADERBOARD_STORAGE_KEY, "[]");
    storage.setItem(DAILY_RUNS_STORAGE_KEY, "[]");
    callsignCounter = 0;
    storage.setItem(RACER_COUNTER_STORAGE_KEY, "0");
}

export function writeLiveHeat(snapshot: LiveHeatSnapshot): void {
    const storage = getStorage();
    if (!storage) return;
    try {
        storage.setItem(LIVE_HEAT_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
        // Ignore storage errors during live telemetry broadcast.
    }
}

export function clearLiveHeat(): void {
    const storage = getStorage();
    if (!storage) return;
    try {
        if (typeof storage.removeItem === "function") {
            storage.removeItem(LIVE_HEAT_STORAGE_KEY);
        } else {
            storage.setItem(LIVE_HEAT_STORAGE_KEY, "");
        }
    } catch {
        // Ignore storage errors during live telemetry cleanup.
    }
}

export function getLiveHeat(nowMs = Date.now(), maxAgeMs = 4500): LiveHeatSnapshot | null {
    const storage = getStorage();
    if (!storage) return null;
    try {
        const raw = storage.getItem(LIVE_HEAT_STORAGE_KEY);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== "object" || parsed === null) return null;
        const candidate = parsed as Record<string, unknown>;
        const tag = typeof candidate.tag === "string" ? sanitizeRacerName(candidate.tag) : "";
        const vehicle = candidate.vehicle === "bike" ? "bike" : candidate.vehicle === "car" ? "car" : null;
        const phase = candidate.phase === "countdown" || candidate.phase === "playing" ? candidate.phase : null;
        const updatedAt = typeof candidate.updatedAt === "number" && Number.isFinite(candidate.updatedAt)
            ? candidate.updatedAt
            : null;
        if (!tag || !vehicle || !phase || updatedAt === null || nowMs - updatedAt > maxAgeMs) {
            return null;
        }
        const stage = candidate.stage === 3 ? 3 : candidate.stage === 2 ? 2 : 1;
        const totalScore = typeof candidate.totalScore === "number" && Number.isFinite(candidate.totalScore)
            ? Math.max(0, Math.floor(candidate.totalScore))
            : 0;
        const pendingPoints = typeof candidate.pendingPoints === "number" && Number.isFinite(candidate.pendingPoints)
            ? Math.max(0, Math.floor(candidate.pendingPoints))
            : 0;
        const multiplier = typeof candidate.multiplier === "number" && Number.isFinite(candidate.multiplier)
            ? Math.max(1, Math.floor(candidate.multiplier))
            : 1;
        const timeRemaining = typeof candidate.timeRemaining === "number" && Number.isFinite(candidate.timeRemaining)
            ? Math.max(0, candidate.timeRemaining)
            : 0;
        const validStatuses: LiveHeatStatus[] = ["countdown", "safe", "at-risk", "bank-or-bust", "banked", "wiped"];
        const status: LiveHeatStatus = validStatuses.includes(candidate.status as LiveHeatStatus)
            ? (candidate.status as LiveHeatStatus)
            : "safe";
        const eventPoints = typeof candidate.eventPoints === "number" && Number.isFinite(candidate.eventPoints)
            ? Math.max(0, Math.floor(candidate.eventPoints))
            : 0;
        return {
            tag,
            vehicle,
            phase,
            stage,
            totalScore,
            pendingPoints,
            multiplier,
            timeRemaining,
            status,
            eventPoints,
            updatedAt,
        };
    } catch {
        return null;
    }
}
