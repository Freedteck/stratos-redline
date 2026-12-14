export interface RunStats {
    totalScore: number;
    unbankedLost: number;
    maxStreak: number;
    hits: number;
    chokes: number;
    cashOuts: number;
}

export interface RunArchetype {
    title: string;
    subtitle: string;
    accent: string;
}

export function computeArchetype(stats: RunStats): RunArchetype {
    if (
        stats.totalScore >= 1200 &&
        stats.maxStreak >= 8 &&
        stats.cashOuts >= 1 &&
        stats.chokes <= 1
    ) {
        return {
            title: "ICE-COLD CLOSER",
            subtitle: "Built the streak. Closed the round.",
            accent: "#00aeef",
        };
    }

    if (stats.unbankedLost >= 500 && stats.unbankedLost > stats.totalScore) {
        return {
            title: "GREED OVERLORD",
            subtitle: "The biggest play was left on the table.",
            accent: "#ffb84d",
        };
    }

    if (
        stats.cashOuts >= 3 &&
        stats.totalScore >= 500 &&
        stats.unbankedLost <= stats.totalScore * 0.25
    ) {
        return {
            title: "CALCULATED BANKER",
            subtitle: "Every risk had a number behind it.",
            accent: "#71e6c1",
        };
    }

    if (
        stats.hits + stats.chokes >= 8 &&
        stats.chokes >= 3 &&
        stats.chokes >= stats.hits * 0.4
    ) {
        return {
            title: "HIGH-VOLTAGE RISKER",
            subtitle: "No safe lines. No quiet moments.",
            accent: "#ff7185",
        };
    }

    return {
        title: "STAGE ROOKIE",
        subtitle: "The lights are on. Your next run starts now.",
        accent: "#00aeef",
    };
}