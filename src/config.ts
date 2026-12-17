export const GAME_CONFIG = {
    baseSpeed: 480,
    maxSpeed: 1220,
    roundDurationSec: 75.0,
} as const;

export function getSpeedProgress(speed: number): number {
    return Math.max(0, Math.min(1, (speed - GAME_CONFIG.baseSpeed) / (GAME_CONFIG.maxSpeed - GAME_CONFIG.baseSpeed)));
}