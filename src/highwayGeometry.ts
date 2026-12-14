export type HighwayEntityShape = "core" | "drain" | "wipeout";

export const HIGHWAY_WIDTH = 960;
export const HIGHWAY_DEFAULT_HEIGHT = 540;
export const HIGHWAY_ROAD_TOP_RATIO = 172 / HIGHWAY_DEFAULT_HEIGHT;
export const CAR_DEPTH = 0.6;
export const CAR_FRONT_EXTENT = 50;
export const CAR_REAR_EXTENT = 37;
export const CAR_HALF_WIDTH = 49;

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

export function roadWidthAt(depth: number): number {
    return 190 + depth * 740;
}

export function laneScreenX(lanePosition: number, depth: number): number {
    return HIGHWAY_WIDTH / 2 + (lanePosition - 1) * roadWidthAt(depth) / 3;
}

export function projectEntity(type: HighwayEntityShape, lane: number, depth: number, height: number): HighwayProjection {
    const projectedDepth = Math.max(0, Math.min(1, depth));
    const size = 9 + projectedDepth * 27;
    const x = laneScreenX(lane, projectedDepth);
    const roadTop = getRoadTop(height);
    const y = roadTop + projectedDepth * (height - roadTop);
    const halfWidth = type === "core" ? size * 0.72 : type === "drain" ? size : size * 0.85;
    const halfHeight = type === "drain" ? size * 0.55 : size;
    return {
        x,
        y,
        depth: projectedDepth,
        size,
        left: x - halfWidth,
        right: x + halfWidth,
        top: y - halfHeight,
        bottom: y + halfHeight,
    };
}

export function projectCar(lanePosition: number, height: number): HighwayProjection {
    const y = getRoadTop(height) + CAR_DEPTH * (height - getRoadTop(height));
    const x = laneScreenX(lanePosition, CAR_DEPTH);
    return {
        x,
        y,
        depth: CAR_DEPTH,
        size: 1,
        left: x - CAR_HALF_WIDTH,
        right: x + CAR_HALF_WIDTH,
        top: y - CAR_FRONT_EXTENT,
        bottom: y + CAR_REAR_EXTENT,
    };
}

export function boundsOverlap(a: ScreenBounds, b: ScreenBounds): boolean {
    return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;
}