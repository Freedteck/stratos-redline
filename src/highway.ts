import { GAME_CONFIG, getSpeedProgress } from "./config";
import { boundsOverlap, CAR_DEPTH, perspectiveDepth, projectCar, projectEntity, VEHICLE_SPECS, type VehicleType } from "./highwayGeometry";

export type HighwayEntityType = "core" | "drain" | "wipeout";
export type HighwayStage = 1 | 2 | 3;
export interface HighwayContact {
    depth: number;
    x: number;
    y: number;
}

export type HighwayEvent =
    | { type: "pickup"; points: number; lane: number; contact: HighwayContact }
    | { type: "nearMiss"; points: number; lane: number; contact: HighwayContact }
    | { type: "drain"; lane: number; lostPoints: number; contact: HighwayContact }
    | { type: "wipeout"; lane: number; lostPoints: number; contact: HighwayContact }
    | { type: "cashOut"; points: number };

export interface HighwayEntity {
    id: number;
    lane: number;
    type: HighwayEntityType;
    depth: number;
    value: number;
    grazed?: boolean;
    nearMissAwarded?: boolean;
}

export interface HighwayState {
    timeRemaining: number;
    totalScore: number;
    pendingPoints: number;
    streak: number;
    maxStreak: number;
    hits: number;
    nearMisses: number;
    chokes: number;
    cashOuts: number;
    lane: number;
    carPosition: number;
    lateralVelocity: number;
    steering: number;
    vehicle: VehicleType;
    speed: number;
    stage: HighwayStage;
    roadOffset: number;
    entities: HighwayEntity[];
    transitionText: string;
    transitionRemaining: number;
    shake: number;
    bankingFlash: number;
    lastBankedPoints: number;
    wipeoutFlash: number;
    lastWipedPoints: number;
}

export const HIGHWAY_STAGE_NAMES: Record<HighwayStage, string> = {
    1: "STRATOS RUSH",
    2: "SHIFT & WEAVE",
    3: "FINAL OVERDRIVE",
};

export function getWorldTravelRate(speed: number): number {
    return 0.30 + getSpeedProgress(speed) * 0.60;
}

export function computeAttractSteering(state: HighwayState): { targetLane: number; shouldCashOut: boolean } {
    const scores = [0, 1, 2].map((lane) => -Math.abs(lane - state.lane) * 6 - (lane === 1 ? 0 : 2));
    for (const entity of state.entities) {
        if (entity.depth < 0.05 || entity.depth > 0.93) continue;
        const urgency = 0.35 + perspectiveDepth(entity.depth) * 2.4;
        if (entity.type === "wipeout") {
            scores[entity.lane] -= 1500 * urgency;
        } else if (entity.type === "drain") {
            scores[entity.lane] -= 640 * urgency;
        } else {
            scores[entity.lane] += 230 * urgency;
        }
    }
    for (const entity of state.entities) {
        if (entity.type === "core" || entity.depth < 0.42 || entity.depth > 0.89) continue;
        for (const lane of [0, 1, 2]) {
            if (Math.abs(lane - entity.lane) === 1 && scores[lane] > -200) {
                scores[lane] += 42;
            }
        }
    }
    let targetLane = state.lane;
    let bestScore = scores[targetLane];
    for (const lane of [0, 1, 2]) {
        if (scores[lane] > bestScore + 8) {
            bestScore = scores[lane];
            targetLane = lane;
        }
    }
    const shouldCashOut = (
        state.pendingPoints >= 900 && (state.streak >= 5 || state.timeRemaining <= 10)
    ) || (state.pendingPoints > 0 && state.timeRemaining <= 6.5);
    return { targetLane, shouldCashOut };
}

const ROUND_DURATION = GAME_CONFIG.roundDurationSec;
const STAGE_DURATION = ROUND_DURATION / 3;
const FIXED_STEP = 1 / 60;
const CORE_VALUES: Record<HighwayStage, number> = { 1: 100, 2: 150, 3: 225 };
const NEAR_MISS_BASE_POINTS = 40;

function getSpeedAtElapsedTime(elapsedTime: number): number {
    const boundedElapsed = Math.max(0, Math.min(ROUND_DURATION, elapsedTime));
    const progress = Math.pow(boundedElapsed / ROUND_DURATION, 1.7);
    return GAME_CONFIG.baseSpeed + (GAME_CONFIG.maxSpeed - GAME_CONFIG.baseSpeed) * progress;
}

function getSpawnIntervalAtElapsedTime(elapsedTime: number): number {
    const boundedElapsed = Math.max(0, Math.min(ROUND_DURATION, elapsedTime));
    if (boundedElapsed < STAGE_DURATION) {
        return 1.55 - 0.47 * (boundedElapsed / STAGE_DURATION);
    }
    const stage2To3Start = STAGE_DURATION;
    const stage3Start = STAGE_DURATION * 2;
    if (boundedElapsed < stage3Start) {
        return 1.08 - 0.08 * ((boundedElapsed - stage2To3Start) / STAGE_DURATION);
    }
    return 1.0;
}

export class HighwaySimulation {
    public state: HighwayState;
    private elapsedTime = 0;
    private spawnElapsed = 0;
    private nextEntityId = 1;
    private lastSafeLane: number | null = null;
    private vehicle: VehicleType = "car";
    private readonly events: HighwayEvent[] = [];
    private readonly random: () => number;

    constructor(random: () => number = Math.random) {
        this.random = random;
        this.state = this.createState();
    }

    private createState(): HighwayState {
        return {
            timeRemaining: ROUND_DURATION,
            totalScore: 0,
            pendingPoints: 0,
            streak: 0,
            maxStreak: 0,
            hits: 0,
            nearMisses: 0,
            chokes: 0,
            cashOuts: 0,
            lane: 1,
            carPosition: 1,
            lateralVelocity: 0,
            steering: 0,
            vehicle: this.vehicle,
            speed: GAME_CONFIG.baseSpeed,
            stage: 1,
            roadOffset: 0,
            entities: [],
            transitionText: "",
            transitionRemaining: 0,
            shake: 0,
            bankingFlash: 0,
            lastBankedPoints: 0,
            wipeoutFlash: 0,
            lastWipedPoints: 0,
        };
    }

    public reset(): void {
        this.state = this.createState();
        this.elapsedTime = 0;
        this.spawnElapsed = 0;
        this.nextEntityId = 1;
        this.lastSafeLane = null;
        this.events.length = 0;
    }

    public setVehicle(vehicle: VehicleType): void {
        this.vehicle = vehicle;
        this.state.vehicle = vehicle;
    }

    public setLane(lane: number): void {
        const nextLane = Math.max(0, Math.min(2, Math.round(lane)));
        this.state.lane = nextLane;
    }

    public shiftLane(direction: -1 | 1): void {
        this.setLane(this.state.lane + direction);
    }

    public cashOut(): number {
        const banked = this.state.pendingPoints;
        if (banked <= 0) {
            return 0;
        }
        this.state.totalScore += banked;
        this.state.pendingPoints = 0;
        this.state.streak = 0;
        this.state.cashOuts += 1;
        this.state.bankingFlash = 0.95;
        this.state.lastBankedPoints = banked;
        this.state.wipeoutFlash = 0;
        this.events.push({ type: "cashOut", points: banked });
        return banked;
    }

    public step(dt: number, height = 540): void {
        if (dt <= 0 || this.state.timeRemaining <= 0) {
            return;
        }

        let remaining = Math.min(dt, ROUND_DURATION, this.state.timeRemaining);
        this.state.shake *= Math.exp(-7 * remaining);
        while (remaining > 0 && this.state.timeRemaining > 0) {
            const step = Math.min(FIXED_STEP, remaining, this.state.timeRemaining);
            this.stepFrame(step, height);
            remaining -= step;
        }
    }

    public drainEvents(): HighwayEvent[] {
        return this.events.splice(0, this.events.length);
    }

    private stepFrame(dt: number, height: number): void {
        this.elapsedTime = Math.min(ROUND_DURATION, this.elapsedTime + dt);
        this.state.timeRemaining = Math.max(0, Math.round((ROUND_DURATION - this.elapsedTime) * 1e9) / 1e9);
        const stage = Math.min(3, Math.floor((this.elapsedTime + 1e-9) / STAGE_DURATION) + 1) as HighwayStage;
        if (stage !== this.state.stage) {
            this.state.stage = stage;
            this.state.transitionText = `STAGE ${stage}: ${HIGHWAY_STAGE_NAMES[stage]}`;
            this.state.transitionRemaining = 2.4;
        }

        this.state.speed = getSpeedAtElapsedTime(this.elapsedTime);
        const travelRate = getWorldTravelRate(this.state.speed);
        const visualScrollMultiplier = 1.15 + getSpeedProgress(this.state.speed) * 2.15;
        this.state.roadOffset = (this.state.roadOffset + travelRate * visualScrollMultiplier * dt) % 1000;
        this.state.transitionRemaining = Math.max(0, this.state.transitionRemaining - dt);
        this.state.bankingFlash = Math.max(0, this.state.bankingFlash - dt);
        this.state.wipeoutFlash = Math.max(0, this.state.wipeoutFlash - dt);
        const spec = VEHICLE_SPECS[this.state.vehicle];
        const previousCarPosition = this.state.carPosition;
        const difference = this.state.lane - this.state.carPosition;
        const maxLateralSpeed = this.state.vehicle === "bike" ? 7.8 : 6.0;
        const maxLateralAccel = this.state.vehicle === "bike" ? 62 : 44;
        const responseGain = spec.steerRate;
        const desiredVelocity = Math.max(-maxLateralSpeed, Math.min(maxLateralSpeed, difference * responseGain));
        const maxDeltaVelocity = maxLateralAccel * dt;
        const velocityDelta = Math.max(
            -maxDeltaVelocity,
            Math.min(maxDeltaVelocity, desiredVelocity - this.state.lateralVelocity)
        );
        this.state.lateralVelocity += velocityDelta;
        this.state.carPosition += this.state.lateralVelocity * dt;
        if (Math.abs(this.state.lane - this.state.carPosition) < 0.002 && Math.abs(this.state.lateralVelocity) < 0.05) {
            this.state.carPosition = this.state.lane;
            this.state.lateralVelocity = 0;
        }
        const leadTurn = Math.max(-1, Math.min(1, difference * 2.4));
        const targetSteering = Math.max(
            -1,
            Math.min(1, (this.state.lateralVelocity / maxLateralSpeed) * 0.74 + leadTurn * 0.26)
        );
        this.state.steering += (targetSteering - this.state.steering) * Math.min(1, dt * 20);
        const nextCarPosition = this.state.carPosition;

        this.spawnElapsed += dt;
        const interval = getSpawnIntervalAtElapsedTime(this.elapsedTime);
        while (this.spawnElapsed >= interval) {
            this.spawnElapsed -= interval;
            this.spawnWave();
        }

        this.state.entities.forEach((entity) => {
            const previousDepth = entity.depth;
            entity.depth += travelRate * dt;
            const contact = this.findContact(entity, previousDepth, entity.depth, previousCarPosition, nextCarPosition, height);
            if (contact) {
                this.resolveCollision(entity, contact);
                entity.depth = 1.03;
            } else {
                const entityBounds = projectEntity(entity.type, entity.lane, entity.depth, height);
                const carBounds = projectCar(this.state.carPosition, height, this.state.vehicle);
                if (
                    entity.type !== "core" &&
                    entityBounds.bottom >= carBounds.top &&
                    entityBounds.top <= carBounds.bottom &&
                    Math.abs(entity.lane - this.state.carPosition) <= 1.15
                ) {
                    entity.grazed = true;
                }
                if (
                    entity.grazed &&
                    !entity.nearMissAwarded &&
                    entity.type !== "core" &&
                    entityBounds.y >= carBounds.y + 6
                ) {
                    entity.nearMissAwarded = true;
                    const points = Math.round(NEAR_MISS_BASE_POINTS * this.getMultiplier(this.state.streak) * spec.nearMissMultiplier);
                    this.state.pendingPoints += points;
                    this.state.nearMisses += 1;
                    this.events.push({
                        type: "nearMiss",
                        points,
                        lane: entity.lane,
                        contact: {
                            depth: CAR_DEPTH,
                            x: (carBounds.x + entityBounds.x) / 2,
                            y: carBounds.y - 8,
                        },
                    });
                }
                if (entityBounds.top > carBounds.bottom) {
                    entity.depth = 1.03;
                }
            }
        });
        this.state.entities = this.state.entities.filter((entity) => entity.depth <= 1.02);
    }

    private findContact(
        entity: HighwayEntity,
        previousDepth: number,
        nextDepth: number,
        previousCarPosition: number,
        nextCarPosition: number,
        height: number
    ): HighwayContact | null {
        const sampleCount = 16;
        let previousSample = 0;
        let contactAt: number | null = null;

        const overlapsAt = (progress: number): boolean => {
            const depth = previousDepth + (nextDepth - previousDepth) * progress;
            const carPosition = previousCarPosition + (nextCarPosition - previousCarPosition) * progress;
            return boundsOverlap(
                projectEntity(entity.type, entity.lane, depth, height),
                projectCar(carPosition, height, this.state.vehicle)
            );
        };

        if (overlapsAt(0)) {
            contactAt = 0;
        } else {
            for (let index = 1; index <= sampleCount; index++) {
                const sample = index / sampleCount;
                if (overlapsAt(sample)) {
                    let low = previousSample;
                    let high = sample;
                    for (let iteration = 0; iteration < 12; iteration++) {
                        const middle = (low + high) / 2;
                        if (overlapsAt(middle)) high = middle;
                        else low = middle;
                    }
                    contactAt = high;
                    break;
                }
                previousSample = sample;
            }
        }

        if (contactAt === null) return null;
        const depth = previousDepth + (nextDepth - previousDepth) * contactAt;
        const carPosition = previousCarPosition + (nextCarPosition - previousCarPosition) * contactAt;
        const entityBounds = projectEntity(entity.type, entity.lane, depth, height);
        const carBounds = projectCar(carPosition, height, this.state.vehicle);
        const left = Math.max(entityBounds.left, carBounds.left);
        const right = Math.min(entityBounds.right, carBounds.right);
        const top = Math.max(entityBounds.top, carBounds.top);
        const bottom = Math.min(entityBounds.bottom, carBounds.bottom);
        return { depth, x: (left + right) / 2, y: (top + bottom) / 2 };
    }

    private spawnWave(): void {
        if (this.state.timeRemaining <= 0) {
            return;
        }

        const roll = this.random();
        const primary = Math.min(2, Math.floor(this.random() * 3));
        const secondary = (primary + 1 + (this.random() < 0.5 ? 0 : 1)) % 3;
        const tertiary = 3 - primary - secondary;

        let wave: Array<{ lane: number; type: HighwayEntityType }>;
        if (this.state.stage === 1) {
            if (roll < 0.08) {
                wave = [
                    { lane: primary, type: "wipeout" },
                    { lane: secondary, type: "core" },
                ];
            } else if (roll < 0.34) {
                wave = [
                    { lane: primary, type: "drain" },
                    { lane: secondary, type: "core" },
                ];
            } else {
                wave = [
                    { lane: primary, type: "core" },
                    { lane: secondary, type: "core" },
                ];
            }
        } else if (this.state.stage === 2) {
            if (roll < 0.22) {
                wave = [
                    { lane: primary, type: "wipeout" },
                    { lane: secondary, type: "drain" },
                    { lane: tertiary, type: "core" },
                ];
            } else if (roll < 0.46) {
                wave = [
                    { lane: primary, type: "drain" },
                    { lane: secondary, type: "drain" },
                    { lane: tertiary, type: "core" },
                ];
            } else if (roll < 0.70) {
                wave = [
                    { lane: primary, type: "wipeout" },
                    { lane: secondary, type: "core" },
                ];
            } else if (roll < 0.85) {
                wave = [
                    { lane: primary, type: "drain" },
                    { lane: secondary, type: "core" },
                ];
            } else {
                wave = [
                    { lane: primary, type: "core" },
                    { lane: secondary, type: "core" },
                ];
            }
        } else if (roll < 0.24) {
            wave = [
                { lane: primary, type: "wipeout" },
                { lane: secondary, type: "wipeout" },
                { lane: tertiary, type: "core" },
            ];
        } else if (roll < 0.50) {
            wave = [
                { lane: primary, type: "wipeout" },
                { lane: secondary, type: "drain" },
                { lane: tertiary, type: "core" },
            ];
        } else if (roll < 0.72) {
            wave = [
                { lane: primary, type: "wipeout" },
                { lane: secondary, type: "core" },
            ];
        } else if (roll < 0.86) {
            wave = [
                { lane: primary, type: "drain" },
                { lane: secondary, type: "drain" },
                { lane: tertiary, type: "core" },
            ];
        } else {
            wave = [
                { lane: primary, type: "core" },
                { lane: secondary, type: "core" },
            ];
        }

        const hazardLanes = new Set(wave.filter((item) => item.type !== "core").map((item) => item.lane));
        const safeLanes = [0, 1, 2].filter((lane) => !hazardLanes.has(lane));
        if (safeLanes.length === 1) {
            let safeLane = safeLanes[0];
            if (this.lastSafeLane !== null && Math.abs(safeLane - this.lastSafeLane) === 2) {
                const centerLane = 1;
                wave = wave.map((item) => {
                    if (item.lane === safeLane) return { ...item, lane: centerLane };
                    if (item.lane === centerLane) return { ...item, lane: safeLane };
                    return item;
                });
                safeLane = centerLane;
            }
            this.lastSafeLane = safeLane;
        } else if (safeLanes.length === 2) {
            const anchor = this.lastSafeLane ?? 1;
            this.lastSafeLane = safeLanes.reduce((best, lane) =>
                Math.abs(lane - anchor) < Math.abs(best - anchor) ? lane : best
            );
        } else {
            this.lastSafeLane = null;
        }

        wave.forEach(({ lane, type }) => {
            this.state.entities.push({
                id: this.nextEntityId++,
                lane,
                type,
                depth: 0,
                value: type === "core" ? CORE_VALUES[this.state.stage] : 0,
            });
        });
    }

    private resolveCollision(entity: HighwayEntity, contact: HighwayContact): void {
        if (entity.type === "core") {
            const multiplier = this.getMultiplier(this.state.streak);
            const points = entity.value * multiplier;
            this.state.pendingPoints += points;
            this.state.streak += 1;
            this.state.hits += 1;
            this.state.maxStreak = Math.max(this.state.maxStreak, this.state.streak);
            this.events.push({ type: "pickup", points, lane: entity.lane, contact });
            return;
        }

        this.state.chokes += 1;
        if (entity.type === "drain") {
            const spec = VEHICLE_SPECS[this.state.vehicle];
            const previousPoints = this.state.pendingPoints;
            this.state.pendingPoints = Math.round(this.state.pendingPoints * spec.drainRetention);
            this.state.streak = Math.max(0, this.state.streak - 2);
            this.state.shake = Math.max(this.state.shake, 5);
            this.events.push({ type: "drain", lane: entity.lane, lostPoints: previousPoints - this.state.pendingPoints, contact });
            return;
        }

        const lostPoints = this.state.pendingPoints;
        this.state.pendingPoints = 0;
        this.state.streak = 0;
        this.state.shake = Math.max(this.state.shake, 12);
        this.state.wipeoutFlash = lostPoints > 0 ? 1.05 : 0.75;
        this.state.lastWipedPoints = lostPoints;
        this.state.bankingFlash = 0;
        this.events.push({ type: "wipeout", lane: entity.lane, lostPoints, contact });
    }

    private getMultiplier(streak: number): number {
        if (streak >= 8) return 8;
        if (streak >= 6) return 5;
        if (streak >= 4) return 3;
        if (streak >= 2) return 2;
        return 1;
    }
}