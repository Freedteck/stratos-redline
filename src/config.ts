export const GAME_CONFIG = {
    trackWidth: 600,
    baseSpeed: 320,
    maxSpeed: 950,
    initialZoneWidth: 96,
    minZoneWidth: 38,
    zoneShrinkFactor: 0.89,
    reticleHalfWidth: 3,
    hitForgivenessPx: 7,
    edgeMargin: 12,
    minZoneJump: 140,
    chokeLockoutSec: 1.0,
    roundDurationSec: 75.0,
} as const;