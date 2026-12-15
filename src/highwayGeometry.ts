export type HighwayEntityShape = "core" | "drain" | "wipeout";
export type VehicleType = "car" | "bike";

export const HIGHWAY_WIDTH = 960;
export const HIGHWAY_DEFAULT_HEIGHT = 540;
export const HIGHWAY_ROAD_TOP_RATIO = 118 / HIGHWAY_DEFAULT_HEIGHT;
export const CAR_DEPTH = 0.76;
export const PERSPECTIVE_FACTOR = 2.75;
export const CAR_FRONT_EXTENT = 50;
export const CAR_REAR_EXTENT = 37;
export const CAR_HALF_WIDTH = 49;
export const BIKE_HALF_WIDTH = 34;

export interface VehicleSpec {
    id: VehicleType;
    label: string;
    shortLabel: string;
    halfWidth: number;
    frontExtent: number;
    rearExtent: number;
    steerRate: number;
    drainRetention: number;
    nearMissMultiplier: number;
    leanRadians: number;
}

export const VEHICLE_SPECS: Record<VehicleType, VehicleSpec> = {
    car: {
        id: "car",
        label: "GT SUPERCAR",
        shortLabel: "GT CAR",
        halfWidth: CAR_HALF_WIDTH,
        frontExtent: CAR_FRONT_EXTENT,
        rearExtent: CAR_REAR_EXTENT,
        steerRate: 12.5,
        drainRetention: 0.65,
        nearMissMultiplier: 1.0,
        leanRadians: 0.075,
    },
    bike: {
        id: "bike",
        label: "APEX SUPERBIKE",
        shortLabel: "SUPERBIKE",
        halfWidth: BIKE_HALF_WIDTH,
        frontExtent: CAR_FRONT_EXTENT,
        rearExtent: CAR_REAR_EXTENT,
        steerRate: 16.5,
        drainRetention: 0.5,
        nearMissMultiplier: 1.25,
        leanRadians: (22 * Math.PI) / 180,
    },
};

export interface ScreenBounds {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

export interface HighwayProjection extends ScreenBounds {
    x: number;
    y: number;
    depth: number;
    size: number;
}

export function getRoadTop(height: number): number {
    return height * HIGHWAY_ROAD_TOP_RATIO;
}

export function perspectiveDepth(depth: number): number {
    const clamped = Math.max(0, Math.min(1.08, depth));
    return clamped / ((1 - clamped) * PERSPECTIVE_FACTOR + clamped);
}

export function worldDepthForScreenDepth(screenDepth: number): number {
    const s = Math.max(0, Math.min(1, screenDepth));
    const denom = 1 + s * (PERSPECTIVE_FACTOR - 1);
    return denom > 0 ? (s * PERSPECTIVE_FACTOR) / denom : 0;
}

export function roadWidthAt(screenDepth: number): number {
    return 224 + screenDepth * 552;
}

export function laneScreenX(lanePosition: number, screenDepth: number): number {
    return HIGHWAY_WIDTH / 2 + (lanePosition - 1) * roadWidthAt(screenDepth) / 3;
}

export function projectEntity(type: HighwayEntityShape, lane: number, depth: number, height: number): HighwayProjection {
    const clampedDepth = Math.max(0, Math.min(1, depth));
    const screenDepth = perspectiveDepth(clampedDepth);
    const size = 9.5 + screenDepth * 28.5;
    const x = laneScreenX(lane, screenDepth);
    const roadTop = getRoadTop(height);
    const y = roadTop + screenDepth * (height - roadTop);
    const halfWidth = type === "core" ? size * 0.72 : type === "drain" ? size : size * 0.85;
    const halfHeight = type === "drain" ? size * 0.55 : size;
    return {
        x,
        y,
        depth: screenDepth,
        size,
        left: x - halfWidth,
        right: x + halfWidth,
        top: y - halfHeight,
        bottom: y + halfHeight,
    };
}

export function projectCar(lanePosition: number, height: number, vehicle: VehicleType = "car"): HighwayProjection {
    const spec = VEHICLE_SPECS[vehicle];
    const y = getRoadTop(height) + CAR_DEPTH * (height - getRoadTop(height));
    const x = laneScreenX(lanePosition, CAR_DEPTH);
    return {
        x,
        y,
        depth: CAR_DEPTH,
        size: 1,
        left: x - spec.halfWidth,
        right: x + spec.halfWidth,
        top: y - spec.frontExtent,
        bottom: y + spec.rearExtent,
    };
}

export function boundsOverlap(a: ScreenBounds, b: ScreenBounds): boolean {
    return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;
}