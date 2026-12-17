import { HIGHWAY_STAGE_NAMES, type HighwayEntity, type HighwayState } from "./highway";
import { getSpeedProgress } from "./config";
import {
    BIKE_HALF_WIDTH,
    CAR_FRONT_EXTENT,
    CAR_HALF_WIDTH,
    CAR_REAR_EXTENT,
    HIGHWAY_DEFAULT_HEIGHT,
    HIGHWAY_WIDTH,
    VEHICLE_SPECS,
    getRoadTop,
    perspectiveDepth,
    projectCar,
    projectEntity,
    roadWidthAt,
} from "./highwayGeometry";
import { getRacerAvatarPalette } from "./racerAvatar";

const WIDTH = HIGHWAY_WIDTH;
const HEIGHT = HIGHWAY_DEFAULT_HEIGHT;
const BLUE = "#00aeef";
const WHITE = "#f4f8fc";
const FONT_DISPLAY = '"Russo One", "Barlow Condensed", Impact, sans-serif';
const FONT_RACE = '"Barlow Condensed", "Arial Narrow", sans-serif';
const FONT_DATA = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

export interface HighwayRenderOptions {
    demoMode?: boolean;
    targetChaser?: { rank: number; tag: string; score: number } | null;
    playerName?: string;
}

function getStageAccent(stage: number): string {
    if (stage >= 3) return "#ffbd55";
    if (stage === 2) return "#70f3d0";
    return BLUE;
}

function getMultiplier(streak: number): number {
    if (streak >= 8) return 8;
    if (streak >= 6) return 5;
    if (streak >= 4) return 3;
    if (streak >= 2) return 2;
    return 1;
}

export function getDisplayKmh(speed: number, streak: number): number {
    const speedNorm = getSpeedProgress(speed);
    const boostBonus = Math.min(32, streak * 4);
    return Math.round(180 + speedNorm * 260 + boostBonus);
}

function getGear(kmh: number): number {
    if (kmh >= 405) return 6;
    if (kmh >= 355) return 5;
    if (kmh >= 305) return 4;
    if (kmh >= 255) return 3;
    if (kmh >= 210) return 2;
    return 1;
}

function drawSkewPlate(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    skew: number,
    fill: string,
    stroke?: string,
    lineWidth = 1.5
): void {
    drawPolygon(
        ctx,
        [
            [x + skew, y],
            [x + w + skew, y],
            [x + w, y + h],
            [x, y + h],
        ],
        fill,
        stroke,
        lineWidth
    );
}

function drawArcStroke(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    stroke: string,
    lineWidth: number,
    segments = 24
): void {
    if (endAngle <= startAngle) return;
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
        const angle = startAngle + ((endAngle - startAngle) * i) / segments;
        const px = cx + Math.cos(angle) * radius;
        const py = cy + Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
}

export interface HighwayContactEffect {
    type: "pickup" | "nearMiss" | "drain" | "wipeout";
    x: number;
    y: number;
    points: number;
    lostPoints: number;
    age: number;
}

export const HIGHWAY_CONTACT_EFFECT_LIFETIME_SEC = 0.58;

function drawPolygon(
    ctx: CanvasRenderingContext2D,
    points: Array<[number, number]>,
    fill: string | CanvasGradient,
    stroke?: string,
    lineWidth = 1
): void {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    points.slice(1).forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
    }
}

function drawStadium(
    ctx: CanvasRenderingContext2D,
    nowSec: number,
    height: number,
    roadTop: number,
    unitScale: number,
    state: HighwayState
): void {
    const accent = getStageAccent(state.stage);
    const streakGlow = Math.min(1, state.streak / 8);
    const skyGrad = ctx.createLinearGradient(0, 0, 0, roadTop);
    skyGrad.addColorStop(0, "#06101d");
    skyGrad.addColorStop(0.68, "#0c2036");
    skyGrad.addColorStop(1, "#153452");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, WIDTH, height);

    ctx.fillStyle = "#081523";
    for (let i = 0; i < 19; i++) {
        const x = i * 54 - 10;
        const buildingWidth = (24 + (i * 13) % 24) * unitScale;
        const buildingHeight = (12 + (i * 17) % 24) * unitScale;
        const y = roadTop * 0.92 - buildingHeight;
        ctx.fillRect(x, y, buildingWidth, buildingHeight);
        ctx.fillStyle = i % 3 === 0 ? "rgba(0, 174, 239, 0.46)" : "rgba(197, 232, 249, 0.26)";
        for (let windowRow = 0; windowRow < 3; windowRow++) {
            ctx.fillRect(x + 5 * unitScale, y + (3 + windowRow * 6) * unitScale, 2 * unitScale, 2 * unitScale);
            ctx.fillRect(x + 12 * unitScale, y + (3 + windowRow * 6) * unitScale, 2 * unitScale, 2 * unitScale);
        }
        ctx.fillStyle = "#081523";
    }

    ctx.fillStyle = "#0d2236";
    ctx.fillRect(0, roadTop * 0.92, WIDTH, roadTop * 0.08);
    ctx.strokeStyle = "rgba(93, 186, 220, 0.34)";
    ctx.lineWidth = 1.8 * unitScale;
    ctx.beginPath();
    ctx.moveTo(0, roadTop * 0.82);
    ctx.lineTo(WIDTH * 0.22, roadTop * 0.72);
    ctx.lineTo(WIDTH * 0.5, roadTop * 0.68);
    ctx.lineTo(WIDTH * 0.78, roadTop * 0.72);
    ctx.lineTo(WIDTH, roadTop * 0.82);
    ctx.stroke();

    for (let side = 0; side < 2; side++) {
        const xStart = side === 0 ? 18 : WIDTH - 224;
        for (let i = 0; i < 13; i++) {
            const light = (i + Math.floor(nowSec * 5)) % 4 === 0;
            ctx.fillStyle = light ? (streakGlow > 0.65 ? WHITE : accent) : (i % 3 === 0 ? "#1680a7" : "#37627b");
            ctx.fillRect(
                xStart + i * 16 * unitScale,
                roadTop * (0.86 + (i % 2) * 0.025),
                4.5 * unitScale,
                2.5 * unitScale
            );
        }
    }

    // Horizon atmospheric bloom so the highway emerges smoothly out of the vanishing horizon
    const horizonBloom = ctx.createLinearGradient(0, roadTop - 16 * unitScale, 0, roadTop + 22 * unitScale);
    horizonBloom.addColorStop(0, "rgba(0, 174, 239, 0)");
    horizonBloom.addColorStop(0.52, state.stage >= 3 ? "rgba(255, 189, 85, 0.22)" : "rgba(84, 212, 255, 0.24)");
    horizonBloom.addColorStop(1, "rgba(0, 174, 239, 0)");
    ctx.fillStyle = horizonBloom;
    ctx.fillRect(0, roadTop - 16 * unitScale, WIDTH, 38 * unitScale);

    ctx.globalAlpha = 0.22 + streakGlow * 0.2;
    ctx.fillStyle = accent;
    ctx.fillRect(0, roadTop - 1.5 * unitScale, WIDTH, (2 + streakGlow * 2) * unitScale);
    ctx.globalAlpha = 1;
}

function drawRoad(
    ctx: CanvasRenderingContext2D,
    state: HighwayState,
    _nowSec: number,
    height: number,
    roadTop: number,
    unitScale: number
): void {
    const stageAccent = getStageAccent(state.stage);
    const speedEnergy = getSpeedProgress(state.speed);
    const roadLength = height - roadTop;
    const topLeft = (WIDTH - roadWidthAt(0)) / 2;
    const bottomLeft = (WIDTH - roadWidthAt(1)) / 2;
    const scroll = state.roadOffset;

    const asphaltGrad = ctx.createLinearGradient(0, roadTop, 0, height);
    asphaltGrad.addColorStop(0, "#0b1624");
    asphaltGrad.addColorStop(0.35, "#112033");
    asphaltGrad.addColorStop(1, "#0c1726");
    drawPolygon(ctx, [
        [topLeft, roadTop],
        [WIDTH - topLeft, roadTop],
        [WIDTH - bottomLeft, height],
        [bottomLeft, height],
    ], asphaltGrad, "#2f475e", 2);

    for (let lane = 0; lane < 3; lane++) {
        const leftAtTop = WIDTH / 2 + (lane - 1.5) * roadWidthAt(0) / 3;
        const rightAtTop = WIDTH / 2 + (lane - 0.5) * roadWidthAt(0) / 3;
        const leftAtBottom = WIDTH / 2 + (lane - 1.5) * roadWidthAt(1) / 3;
        const rightAtBottom = WIDTH / 2 + (lane - 0.5) * roadWidthAt(1) / 3;
        drawPolygon(ctx, [
            [leftAtTop, roadTop], [rightAtTop, roadTop], [rightAtBottom, height], [leftAtBottom, height],
        ], lane === 1 ? "rgba(122, 174, 212, 0.045)" : "rgba(4, 11, 20, 0.14)");

        // Subtle twin tire-track sheen down the center of each lane for 3D depth cues
        const trackCenterTop = (leftAtTop + rightAtTop) / 2;
        const trackCenterBottom = (leftAtBottom + rightAtBottom) / 2;
        const trackOffsetTop = roadWidthAt(0) * 0.055;
        const trackOffsetBottom = roadWidthAt(1) * 0.055;
        for (const side of [-1, 1]) {
            drawPolygon(ctx, [
                [trackCenterTop + side * trackOffsetTop - 1, roadTop],
                [trackCenterTop + side * trackOffsetTop + 1, roadTop],
                [trackCenterBottom + side * trackOffsetBottom + 4, height],
                [trackCenterBottom + side * trackOffsetBottom - 4, height],
            ], "rgba(180, 220, 248, 0.025)");
        }
    }

    // 3D foreshortened alternating rumble curbs locked 1:1 to world travel scroll
    const curbColorA = state.stage >= 3 ? "#ff536d" : stageAccent;
    const curbColorB = "#e8f4fc";
    const curbSegments = 22;
    const curbPhase = (scroll * curbSegments) % 2;
    for (let i = -2; i < curbSegments; i++) {
        const u0 = Math.max(0, Math.min(1, (i + curbPhase) / curbSegments));
        const u1 = Math.max(0, Math.min(1, (i + 1 + curbPhase) / curbSegments));
        if (u1 <= u0) continue;
        const s0 = perspectiveDepth(u0);
        const s1 = perspectiveDepth(u1);
        const y0 = roadTop + s0 * roadLength;
        const y1 = roadTop + s1 * roadLength;
        const left0 = (WIDTH - roadWidthAt(s0)) / 2;
        const left1 = (WIDTH - roadWidthAt(s1)) / 2;
        const w0 = 4 + s0 * 12;
        const w1 = 4 + s1 * 12;
        const isStripeA = ((i % 2) + 2) % 2 === 0;
        const curbFill = isStripeA ? curbColorA : curbColorB;
        drawPolygon(ctx, [
            [left0 - w0, y0], [left0, y0], [left1, y1], [left1 - w1, y1],
        ], curbFill);
        drawPolygon(ctx, [
            [WIDTH - left0, y0], [WIDTH - left0 + w0, y0], [WIDTH - left1 + w1, y1], [WIDTH - left1, y1],
        ], curbFill);
    }

    // 3D foreshortened speed chevrons on center lane
    const chevronCount = 5;
    const chevronPhase = (scroll * chevronCount) % 1;
    for (let i = 0; i < chevronCount; i++) {
        const u = (i + chevronPhase) / chevronCount;
        if (u < 0.05 || u > 0.96) continue;
        const s = perspectiveDepth(u);
        const y = roadTop + s * roadLength;
        const halfW = (8 + s * 34) * unitScale;
        const h = (3 + s * 13) * unitScale;
        ctx.strokeStyle = stageAccent;
        ctx.globalAlpha = 0.06 + s * (0.18 + speedEnergy * 0.14);
        ctx.lineWidth = (1.2 + s * 2.2) * unitScale;
        ctx.beginPath();
        ctx.moveTo(WIDTH / 2 - halfW, y + h);
        ctx.lineTo(WIDTH / 2, y);
        ctx.lineTo(WIDTH / 2 + halfW, y + h);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 3D foreshortened lane divider dashes locked 1:1 to world travel scroll
    const dashCount = 10;
    const dashSpan = 0.046;
    const dashPhase = (scroll * dashCount) % 1;
    for (const boundary of [1, 2]) {
        for (let i = -1; i < dashCount; i++) {
            const u0 = Math.max(0, (i + dashPhase) / dashCount);
            const u1 = Math.min(1, u0 + dashSpan);
            if (u1 <= u0 || u0 >= 1) continue;
            const s0 = perspectiveDepth(u0);
            const s1 = perspectiveDepth(u1);
            const y0 = roadTop + s0 * roadLength;
            const y1 = roadTop + s1 * roadLength;
            const x0 = WIDTH / 2 + (boundary - 1.5) * roadWidthAt(s0) / 3;
            const x1 = WIDTH / 2 + (boundary - 1.5) * roadWidthAt(s1) / 3;
            const hw0 = (0.9 + s0 * 2.8) * unitScale;
            const hw1 = (0.9 + s1 * 2.8) * unitScale;
            drawPolygon(ctx, [
                [x0 - hw0, y0],
                [x0 + hw0, y0],
                [x1 + hw1, y1],
                [x1 - hw1, y1],
            ], `rgba(226, 242, 252, ${0.22 + s0 * 0.68})`);
        }
    }

    // Straight perspective neon outer barrier rails aligned cleanly to curb outer edge
    const streakEnergy = Math.min(1, state.streak / 10);
    ctx.save();
    ctx.strokeStyle = stageAccent;
    ctx.lineWidth = (2.4 + speedEnergy * 0.8) * unitScale;
    ctx.globalAlpha = 0.56 + Math.max(speedEnergy * 0.22, streakEnergy * 0.28);
    ctx.shadowColor = stageAccent;
    ctx.shadowBlur = (6 + speedEnergy * 8 + streakEnergy * 8) * unitScale;
    ctx.beginPath();
    ctx.moveTo(topLeft - 6, roadTop);
    ctx.lineTo(bottomLeft - 19, height);
    ctx.moveTo(WIDTH - topLeft + 6, roadTop);
    ctx.lineTo(WIDTH - bottomLeft + 19, height);
    ctx.stroke();
    ctx.restore();

    // Peripheral speed streaks outside the barriers, locked to accumulated roadOffset
    const lineCount = 6 + Math.round(14 * Math.max(speedEnergy, streakEnergy));
    for (let i = 0; i < lineCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const u = ((scroll * 1.5 + i * 0.137) % 1);
        const s = perspectiveDepth(u);
        const y = roadTop + s * roadLength;
        const edge = WIDTH / 2 + side * (roadWidthAt(s) * 0.5 + 14 + s * 22);
        const len = (8 + (speedEnergy * 38 + streakEnergy * 24) * (0.35 + s * 0.9)) * unitScale;
        ctx.globalAlpha = (0.12 + Math.max(speedEnergy, streakEnergy) * 0.48) * Math.min(1, s * 2.2);
        ctx.strokeStyle = i % 3 === 0 ? WHITE : stageAccent;
        ctx.lineWidth = (0.9 + s * 1.4) * unitScale;
        ctx.beginPath();
        ctx.moveTo(edge, y);
        ctx.lineTo(edge + side * len * 0.42, y + len);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 3D foreshortened roadside light stanchions
    const postCount = 10;
    const postPhase = (scroll * postCount * 0.5) % 1;
    for (let i = 0; i < postCount; i++) {
        const u = (i + postPhase) / postCount;
        const s = perspectiveDepth(u);
        const y = roadTop + s * roadLength;
        const roadHalf = roadWidthAt(s) / 2;
        const size = (1.6 + s * 11.5) * unitScale;
        const alpha = Math.min(1, 0.25 + u * 2.2);
        ctx.globalAlpha = alpha;
        for (const direction of [-1, 1]) {
            const x = WIDTH / 2 + direction * (roadHalf + 11 + s * 26);
            ctx.fillStyle = "#334b60";
            ctx.fillRect(x - size * 0.26, y - size * 2.1, size * 0.52, size * 2.1);
            ctx.fillStyle = "#607d94";
            ctx.fillRect(x - size * 0.5, y - size * 2.4, size, size * 0.46);
            ctx.fillStyle = i % 2 === 0 ? "#89e7ff" : "#f1f8ff";
            ctx.fillRect(x - size * 0.6, y - size * 2.6, size * 1.2, size * 0.65);
        }
    }
    ctx.globalAlpha = 1;

    // Overhead light gantry travelling smoothly from horizon all the way past the foreground camera
    const gantryU = (scroll * 0.55) % 1;
    if (gantryU > 0.03 && gantryU < 0.99) {
        const gs = perspectiveDepth(gantryU);
        const gy = roadTop + gs * roadLength;
        const halfRoad = roadWidthAt(gs) / 2;
        const postOffset = halfRoad + (10 + gs * 28);
        const beamHeight = (24 + gs * 136) * unitScale;
        const beamY = gy - beamHeight;
        const postWidth = (1.8 + gs * 6.2) * unitScale;
        ctx.save();
        ctx.globalAlpha = Math.min(0.68, 0.14 + gs * 0.58) * (gantryU > 0.9 ? (1 - gantryU) / 0.1 : 1);
        ctx.fillStyle = "#152b40";
        ctx.fillRect(WIDTH / 2 - postOffset - postWidth, beamY, postWidth, beamHeight);
        ctx.fillRect(WIDTH / 2 + postOffset, beamY, postWidth, beamHeight);
        ctx.fillRect(WIDTH / 2 - postOffset - postWidth, beamY, (postOffset + postWidth) * 2, (3 + gs * 5.5) * unitScale);
        ctx.fillStyle = stageAccent;
        ctx.shadowColor = stageAccent;
        ctx.shadowBlur = 9 * gs;
        for (const frac of [-0.55, 0, 0.55]) {
            const lampW = (8 + gs * 24) * unitScale;
            const lampH = (1.8 + gs * 3.8) * unitScale;
            ctx.fillRect(WIDTH / 2 + frac * halfRoad - lampW / 2, beamY + (2.5 + gs * 3.5) * unitScale, lampW, lampH);
        }
        ctx.restore();
    }

    // Horizon mist veil right at roadTop so distant dashes/curbs blend naturally into sky
    const mistGrad = ctx.createLinearGradient(0, roadTop, 0, roadTop + 26 * unitScale);
    mistGrad.addColorStop(0, "rgba(12, 28, 46, 0.55)");
    mistGrad.addColorStop(1, "rgba(12, 28, 46, 0)");
    ctx.fillStyle = mistGrad;
    ctx.fillRect(topLeft - 12, roadTop, roadWidthAt(0) + 24, 26 * unitScale);
}

function entityColor(entity: HighwayEntity): string {
    if (entity.type === "drain") return "#ffbd55";
    if (entity.type === "wipeout") return "#ff536d";
    return "#70f3d0";
}

function drawEntity(ctx: CanvasRenderingContext2D, entity: HighwayEntity, height: number): void {
    const projection = projectEntity(entity.type, entity.lane, entity.depth, height);
    const { x, y, size } = projection;
    const depth = projection.depth;
    const color = entityColor(entity);
    const horizonAlpha = Math.min(1, 0.34 + Math.max(0, entity.depth) / 0.075 * 0.66);

    ctx.save();
    ctx.globalAlpha = horizonAlpha;

    // Ground contact shadow / glow directly on the lane beneath the entity
    const shadowY = y + size * (entity.type === "drain" ? 0.56 : 0.94);
    const shadowHalfW = size * (entity.type === "drain" ? 0.96 : 0.72);
    const shadowHalfH = Math.max(2, size * 0.18);
    drawPolygon(ctx, [
        [x - shadowHalfW, shadowY],
        [x, shadowY - shadowHalfH],
        [x + shadowHalfW, shadowY],
        [x, shadowY + shadowHalfH],
    ], "rgba(3, 9, 18, 0.54)");

    ctx.shadowColor = color;
    ctx.shadowBlur = 6 + depth * 13;
    ctx.fillStyle = color;
    if (entity.type === "core") {
        // Faceted 2.5D Nitro Core energy prism
        drawPolygon(ctx, [
            [x, y - size],
            [x + size * 0.72, y],
            [x, y + size],
            [x - size * 0.72, y],
        ], "#17b897", "#dffeff", Math.max(1, depth * 2));
        drawPolygon(ctx, [
            [x, y - size],
            [x + size * 0.72, y],
            [x, y + size * 0.18],
            [x - size * 0.72, y],
        ], color);
        drawPolygon(ctx, [
            [x, y - size * 0.56],
            [x + size * 0.34, y],
            [x, y + size * 0.56],
            [x - size * 0.34, y],
        ], "#ebffff");
    } else if (entity.type === "drain") {
        // Beveled 2.5D EMP road strip across the lane
        const topW = size * 0.78;
        const botW = size;
        const topY = y - size * 0.55;
        const midY = y + size * 0.24;
        const botY = y + size * 0.55;
        drawPolygon(ctx, [
            [x - botW, midY], [x + botW, midY], [x + botW, botY], [x - botW, botY],
        ], "#8d5211", "#ffd996", Math.max(0.8, depth * 1.4));
        drawPolygon(ctx, [
            [x - topW, topY], [x + topW, topY], [x + botW, midY], [x - botW, midY],
        ], color, "#fff0d4", Math.max(1, depth * 1.8));
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#172236";
        ctx.font = `900 ${Math.max(9, size * 0.88)}px ${FONT_DISPLAY}`;
        ctx.textAlign = "center";
        ctx.fillText("!", x, y + size * 0.16);
    } else {
        // 2.5D extruded Roadblock barrier with front vertical face & bevel top
        const hwTop = size * 0.76;
        const hwBot = size * 0.85;
        const topY = y - size * 0.92;
        const shoulderY = y - size * 0.42;
        const botY = y + size * 0.95;
        // Top beveled warning cap
        drawPolygon(ctx, [
            [x - hwTop * 0.84, topY],
            [x + hwTop * 0.84, topY],
            [x + hwBot, shoulderY],
            [x - hwBot, shoulderY],
        ], "#ff8598", "#ffe6ea", Math.max(1, depth * 1.6));
        // Front vertical barrier face
        drawPolygon(ctx, [
            [x - hwBot, shoulderY],
            [x + hwBot, shoulderY],
            [x + hwBot * 0.92, botY],
            [x - hwBot * 0.92, botY],
        ], "#c92746", "#ffd4dc", Math.max(1, depth * 2));
        // Recessed dark hazard panel
        drawPolygon(ctx, [
            [x - hwBot * 0.68, shoulderY + size * 0.18],
            [x + hwBot * 0.68, shoulderY + size * 0.18],
            [x + hwBot * 0.62, botY - size * 0.16],
            [x - hwBot * 0.62, botY - size * 0.16],
        ], "#26101c");
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#fff2f5";
        ctx.lineWidth = Math.max(1.5, depth * 3);
        ctx.beginPath();
        const cx0 = size * 0.34;
        const cyMid = (shoulderY + botY) / 2;
        ctx.moveTo(x - cx0, cyMid - cx0 * 0.78);
        ctx.lineTo(x + cx0, cyMid + cx0 * 0.78);
        ctx.moveTo(x + cx0, cyMid - cx0 * 0.78);
        ctx.lineTo(x - cx0, cyMid + cx0 * 0.78);
        ctx.stroke();
    }
    ctx.restore();
}

function drawCar(ctx: CanvasRenderingContext2D, state: HighwayState, height: number): void {
    const projection = projectCar(state.carPosition, height);
    const { x, y, size } = projection;
    const streakGlow = Math.min(1, state.streak / 8);
    const roll = state.steering * 2.8;
    const shadowShift = -state.steering * 3.8;
    const frontWheelAngle = state.steering * 0.28;
    const treadPhase = (state.roadOffset * 240) % 7;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(state.steering * 0.092);
    ctx.scale(size, size);

    // Planted asphalt ground shadow under chassis (shifts with weight transfer)
    drawPolygon(ctx, [
        [-38 + shadowShift, -36],
        [38 + shadowShift, -36],
        [46 + shadowShift, CAR_REAR_EXTENT + 4],
        [-46 + shadowShift, CAR_REAR_EXTENT + 4],
    ], "rgba(3, 8, 16, 0.58)");

    // Steered front tires peeking inside flared front arches
    for (const wx of [-36, 36]) {
        ctx.save();
        ctx.translate(wx, -26);
        ctx.rotate(frontWheelAngle);
        drawPolygon(ctx, [
            [-5.5, -10], [5.5, -10], [6, 10], [-6, 10],
        ], "#070c14", "#4d647a", 1.1);
        ctx.fillStyle = "#2b4257";
        ctx.fillRect(wx < 0 ? -4 : 1.5, -6, 2.5, 12);
        ctx.restore();
    }

    // Wide rear racing slicks with rolling tread grooves
    for (const side of [-1, 1]) {
        const inner = side * 28;
        const outer = side * 43;
        drawPolygon(ctx, [
            [inner, 10], [outer, 12], [outer, CAR_REAR_EXTENT], [inner, CAR_REAR_EXTENT],
        ], "#070c14", "#3b5064", 1.2);
        ctx.strokeStyle = "#1c2b3a";
        ctx.lineWidth = 1.2;
        for (let ty = 13 + treadPhase; ty < CAR_REAR_EXTENT - 1; ty += 6) {
            ctx.beginPath();
            ctx.moveTo(inner + side * 2, ty);
            ctx.lineTo(outer - side * 2, ty + 1);
            ctx.stroke();
        }
    }

    // Sculpted widebody lower GT chassis & aero splitter (stays within ±CAR_HALF_WIDTH and -CAR_FRONT_EXTENT..CAR_REAR_EXTENT)
    ctx.shadowColor = streakGlow > 0 ? BLUE : "rgba(0, 174, 239, 0.28)";
    ctx.shadowBlur = 7 + streakGlow * 18;
    const bodyGrad = ctx.createLinearGradient(-44, -CAR_FRONT_EXTENT, 44, CAR_REAR_EXTENT);
    bodyGrad.addColorStop(0, "#096996");
    bodyGrad.addColorStop(0.48, "#16b8f3");
    bodyGrad.addColorStop(1, "#06537a");
    drawPolygon(ctx, [
        [-17, -CAR_FRONT_EXTENT],
        [-29, -38],
        [-38, -18],
        [-45, 7],
        [-44, 27],
        [-36, CAR_REAR_EXTENT - 2],
        [36, CAR_REAR_EXTENT - 2],
        [44, 27],
        [45, 7],
        [38, -18],
        [29, -38],
        [17, -CAR_FRONT_EXTENT],
    ], bodyGrad, "#bfefff", 1.5);
    ctx.shadowBlur = 0;

    // Aero side mirrors aligned cleanly to ±CAR_HALF_WIDTH (49px)
    drawPolygon(ctx, [[-38, -11], [-45, -15], [-CAR_HALF_WIDTH, -11], [-43, -6]], "#0aa4e0", "#d4f7ff", 1);
    drawPolygon(ctx, [[38, -11], [45, -15], [CAR_HALF_WIDTH, -11], [43, -6]], "#0aa4e0", "#d4f7ff", 1);

    // Sculpted rear haunches & side NACA intakes (shifted slightly with suspension roll for 3D depth)
    drawPolygon(ctx, [[-28 + roll * 0.5, -14], [-38 + roll * 0.4, 6], [-40 + roll * 0.3, 24], [-29 + roll * 0.5, 25], [-23 + roll * 0.7, -4]], "#075d87", "#62d4ff", 1);
    drawPolygon(ctx, [[28 + roll * 0.5, -14], [38 + roll * 0.4, 6], [40 + roll * 0.3, 24], [29 + roll * 0.5, 25], [23 + roll * 0.7, -4]], "#075d87", "#62d4ff", 1);

    // Upper hood & roof deck with 3D body-roll parallax
    const cabinGrad = ctx.createLinearGradient(roll - 26, -44, roll + 26, 18);
    cabinGrad.addColorStop(0, "#5ad9ff");
    cabinGrad.addColorStop(0.55, "#00aeef");
    cabinGrad.addColorStop(1, "#08709e");
    drawPolygon(ctx, [
        [-26 + roll * 0.7, -15],
        [-22 + roll * 0.6, -36],
        [-14 + roll * 0.5, -45],
        [14 + roll * 0.5, -45],
        [22 + roll * 0.6, -36],
        [26 + roll * 0.7, -15],
        [23 + roll, 14],
        [-23 + roll, 14],
    ], cabinGrad, "#b3f0ff", 1.2);

    // Tinted wrap-around windshield + fastback rear glasshouse & engine louvers
    drawPolygon(ctx, [
        [-20 + roll * 0.8, -18],
        [-15 + roll * 0.7, -36],
        [0 + roll * 0.7, -40],
        [15 + roll * 0.7, -36],
        [20 + roll * 0.8, -18],
        [16 + roll, -7],
        [-16 + roll, -7],
    ], "#0b1e31", "#93e8ff", 1.2);
    drawPolygon(ctx, [
        [-15 + roll, -4],
        [15 + roll, -4],
        [12 + roll, 14],
        [-12 + roll, 14],
    ], "#0d2236", "#5ec9f0", 1);
    ctx.fillStyle = "#1c3b57";
    for (const ly of [0, 4, 8]) {
        ctx.fillRect(-9 + roll, ly, 18, 2);
    }

    // Active GT rear wing + vertical endplates (3D chase-cam signature)
    drawPolygon(ctx, [
        [-42 + roll * 0.8, 17],
        [42 + roll * 0.8, 17],
        [40 + roll * 0.8, 22.5],
        [-40 + roll * 0.8, 22.5],
    ], "#0d2438", "#9be9ff", 1.2);
    drawPolygon(ctx, [[-44 + roll * 0.8, 15], [-40 + roll * 0.8, 16], [-40 + roll * 0.8, 25], [-44 + roll * 0.8, 24]], "#091826", "#79dcfb", 1);
    drawPolygon(ctx, [[44 + roll * 0.8, 15], [40 + roll * 0.8, 16], [40 + roll * 0.8, 25], [44 + roll * 0.8, 24]], "#091826", "#79dcfb", 1);

    // Recessed rear fascia, glowing crimson C-blade LED taillights & 4-fin carbon diffuser
    drawPolygon(ctx, [
        [-37, 24], [37, 24], [35, CAR_REAR_EXTENT - 1], [-35, CAR_REAR_EXTENT - 1],
    ], "#0a1522", "#3e5870", 1.1);

    ctx.save();
    ctx.fillStyle = "#ff3858";
    ctx.shadowColor = "#ff1e42";
    ctx.shadowBlur = 11;
    // Left & right sculpted LED tail blades + center lightbar accent
    drawPolygon(ctx, [[-35, 25.5], [-16, 26.5], [-18, 30.5], [-34, 30]], "#ff3858");
    drawPolygon(ctx, [[35, 25.5], [16, 26.5], [18, 30.5], [34, 30]], "#ff3858");
    ctx.fillStyle = "#ff9bb0";
    ctx.fillRect(-33, 27, 13, 1.6);
    ctx.fillRect(20, 27, 13, 1.6);
    ctx.fillStyle = "rgba(255, 56, 88, 0.78)";
    ctx.fillRect(-14, 27.2, 28, 1.6);
    ctx.restore();

    // Carbon diffuser strakes & twin titanium exhaust ports
    ctx.fillStyle = "#2b4257";
    for (const fx of [-22, -7, 6, 21]) {
        ctx.fillRect(fx, 31.5, 1.8, 4.5);
    }
    ctx.fillStyle = "#dff8ff";
    ctx.fillRect(-16, 32, 6.5, 3.2);
    ctx.fillRect(9.5, 32, 6.5, 3.2);

    if (streakGlow > 0) {
        const flameLength = 12 + streakGlow * 24;
        ctx.globalAlpha = 0.4 + streakGlow * 0.48;
        ctx.shadowColor = "#00aeef";
        ctx.shadowBlur = 12 + streakGlow * 18;
        drawPolygon(ctx, [[-16.5, 35], [-9, 35], [-12.5, 35 + flameLength], [-22, 42]], "#00aeef", "#a6f2ff", 1);
        drawPolygon(ctx, [[9, 35], [16.5, 35], [22, 42], [12.5, 35 + flameLength]], "#00aeef", "#a6f2ff", 1);
        ctx.shadowBlur = 0;
        ctx.globalAlpha *= 0.9;
        drawPolygon(ctx, [[-14.5, 36], [-10.5, 36], [-13, 35 + flameLength * 0.65], [-18, 41]], "#fff3c4");
        drawPolygon(ctx, [[10.5, 36], [14.5, 36], [18, 41], [13, 35 + flameLength * 0.65]], "#fff3c4");
    }
    ctx.restore();
    ctx.globalAlpha = 1;
}

function drawSuperbike(ctx: CanvasRenderingContext2D, state: HighwayState, height: number, playerName: string): void {
    const projection = projectCar(state.carPosition, height, "bike");
    const { x, y, size } = projection;
    const streakGlow = Math.min(1, state.streak / 8);
    const helmetPalette = getRacerAvatarPalette(playerName);
    const riderShift = state.steering * 4.8;
    const shadowShift = -state.steering * 3.8;
    const frontWheelAngle = state.steering * 0.26;
    const treadPhase = (state.roadOffset * 260) % 9;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(state.steering * VEHICLE_SPECS.bike.leanRadians);
    ctx.scale(size, size);
    ctx.shadowBlur = 0;

    // Planted asphalt contact shadow directly under the bike
    drawPolygon(ctx, [
        [-12 + shadowShift, -34], [12 + shadowShift, -34], [16 + shadowShift, CAR_REAR_EXTENT + 3], [-16 + shadowShift, CAR_REAR_EXTENT + 3],
    ], "rgba(3, 8, 16, 0.56)");

    // Steered front tire & fork ahead of the nose fairing (within -CAR_FRONT_EXTENT)
    ctx.save();
    ctx.translate(0, -41);
    ctx.rotate(frontWheelAngle);
    drawPolygon(ctx, [
        [-4.5, -8.5], [4.5, -8.5], [5, 7], [-5, 7],
    ], "#080c12", "#4b6278", 1.1);
    ctx.fillStyle = "#54d4ff";
    ctx.fillRect(-1.5, -6.5, 3, 5);
    ctx.restore();

    // Compact front nose fairing & aero bubble windscreen (front tip at -CAR_FRONT_EXTENT)
    drawPolygon(ctx, [
        [-6, -CAR_FRONT_EXTENT], [6, -CAR_FRONT_EXTENT], [13, -36], [14, -23], [-14, -23], [-13, -36],
    ], "#087eb0", "#c9f3ff", 1.4);
    drawPolygon(ctx, [
        [-8, -44], [0, -CAR_FRONT_EXTENT + 2], [8, -44], [10, -30], [-10, -30],
    ], "#0a1e32", "#8be4ff", 1.1);

    // Distinct clip-on handlebars, brake/clutch levers & bar-end mirrors aligned to BIKE_HALF_WIDTH (34px)
    drawPolygon(ctx, [[-11, -27], [-26, -24], [-26, -21], [-11, -23]], "#9cb6cb", "#dff4ff", 0.9);
    drawPolygon(ctx, [[11, -27], [26, -24], [26, -21], [11, -23]], "#9cb6cb", "#dff4ff", 0.9);
    drawPolygon(ctx, [[-18, -26], [-27, -24.5], [-27, -20.5], [-18, -22]], "#0b111a", "#4f667a", 0.9);
    drawPolygon(ctx, [[18, -26], [27, -24.5], [27, -20.5], [18, -22]], "#0b111a", "#4f667a", 0.9);
    ctx.strokeStyle = "#c8dfef";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-19, -27);
    ctx.lineTo(-26, -28);
    ctx.moveTo(19, -27);
    ctx.lineTo(26, -28);
    ctx.stroke();
    drawPolygon(ctx, [[-27, -24], [-BIKE_HALF_WIDTH, -25], [-BIKE_HALF_WIDTH, -19], [-28, -19]], "#0e2236", "#9be9ff", 1.1);
    drawPolygon(ctx, [[27, -24], [BIKE_HALF_WIDTH, -25], [BIKE_HALF_WIDTH, -19], [28, -19]], "#0e2236", "#9be9ff", 1.1);
    ctx.fillStyle = "#8ce8ff";
    ctx.fillRect(-BIKE_HALF_WIDTH + 1.5, -23.5, 4.5, 3);
    ctx.fillRect(BIKE_HALF_WIDTH - 6, -23.5, 4.5, 3);

    // Sculpted metallic fuel tank & mid-fairing winglets
    const tankGrad = ctx.createLinearGradient(-14, -24, 14, 10);
    tankGrad.addColorStop(0, "#24bef7");
    tankGrad.addColorStop(0.55, "#0a7eb0");
    tankGrad.addColorStop(1, "#074e73");
    drawPolygon(ctx, [
        [-12, -24], [12, -24], [15, -4], [11, 10], [-11, 10], [-15, -4],
    ], tankGrad, "#76dcff", 1.1);

    // Rear swingarm struts & right-side angled carbon/titanium exhaust muffler
    drawPolygon(ctx, [[-14, 12], [-10, 12], [-11, 31], [-15, 29]], "#1b2b3c", "#6f8ba3", 1);
    drawPolygon(ctx, [[10, 12], [14, 12], [15, 29], [11, 31]], "#1b2b3c", "#6f8ba3", 1);
    drawPolygon(ctx, [[12, 14], [16.5, 16], [17.5, 27], [13.5, 28]], "#182430", "#9db7cc", 1);
    ctx.fillStyle = "#d9f4ff";
    ctx.fillRect(14.5, 26.5, 2.5, 2);

    // Wide black treaded rear tire (y = 11 to CAR_REAR_EXTENT = 37)
    drawPolygon(ctx, [
        [-10, 11], [10, 11], [12, 18], [12, 31], [9, CAR_REAR_EXTENT], [-9, CAR_REAR_EXTENT], [-12, 31], [-12, 18],
    ], "#080c12", "#324354", 1.4);
    drawPolygon(ctx, [
        [-6, 12], [6, 12], [7, 35], [-7, 35],
    ], "#131b26");
    ctx.strokeStyle = "#223041";
    ctx.lineWidth = 1.3;
    for (let ty = 14 + treadPhase; ty < CAR_REAR_EXTENT - 2; ty += 6.5) {
        ctx.beginPath();
        ctx.moveTo(-9.5, ty + 1.5);
        ctx.lineTo(0, ty - 1);
        ctx.lineTo(9.5, ty + 1.5);
        ctx.stroke();
    }
    ctx.save();
    ctx.strokeStyle = "#54d4ff";
    ctx.shadowColor = "#00aeef";
    ctx.shadowBlur = 7 + streakGlow * 8;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-11.2, 19);
    ctx.lineTo(-11.2, 31);
    ctx.moveTo(11.2, 19);
    ctx.lineTo(11.2, 31);
    ctx.stroke();
    ctx.restore();

    // Narrow, razor-tapered tail fairing & twin red LED tail blades
    drawPolygon(ctx, [
        [-12, 4], [12, 4], [10, 15], [6, 21], [-6, 21], [-10, 15],
    ], "#0d2034", "#7ee0ff", 1.2);
    drawPolygon(ctx, [
        [-8, 5], [8, 5], [5, 19], [-5, 19],
    ], "#00aeef", "#d8f6ff", 0.9);
    ctx.save();
    ctx.fillStyle = "#ff4464";
    ctx.shadowColor = "#ff1f46";
    ctx.shadowBlur = 10;
    drawPolygon(ctx, [[-10.5, 13.5], [-3.5, 16.5], [-4.5, 19], [-11, 16]], "#ff4464");
    drawPolygon(ctx, [[10.5, 13.5], [3.5, 16.5], [4.5, 19], [11, 16]], "#ff4464");
    ctx.restore();

    // Rider tucked lower legs / knee sliders shifting inside the apex
    const leftKneeOut = Math.max(0, -state.steering) * 3.5;
    const rightKneeOut = Math.max(0, state.steering) * 3.5;
    drawPolygon(ctx, [[-14 - leftKneeOut, 0], [-17 - leftKneeOut, 7], [-14 - leftKneeOut * 0.6, 15], [-10, 14], [-11, 3]], "#101a28", "#4f6b85", 1);
    drawPolygon(ctx, [[14 + rightKneeOut, 0], [17 + rightKneeOut, 7], [14 + rightKneeOut * 0.6, 15], [10, 14], [11, 3]], "#101a28", "#4f6b85", 1);
    ctx.fillStyle = "#dff7ff";
    ctx.fillRect(-16.5 - leftKneeOut, 6, 2.5, 4);
    ctx.fillRect(14 + rightKneeOut, 6, 2.5, 4);

    // Rider arms & gloved hands reaching from leaning shoulders onto the clip-on grips
    drawPolygon(ctx, [
        [-14 + riderShift, -17], [-23, -23.5], [-21, -20], [-13 + riderShift, -11],
    ], "#132131", "#5b7d9b", 1);
    drawPolygon(ctx, [
        [14 + riderShift, -17], [23, -23.5], [21, -20], [13 + riderShift, -11],
    ], "#132131", "#5b7d9b", 1);

    // Rider torso & broad armored shoulders leaning into the turn
    drawPolygon(ctx, [
        [-16 + riderShift, -18], [-11 + riderShift, -23], [11 + riderShift, -23], [16 + riderShift, -18],
        [15 + riderShift, -6], [10 + riderShift * 0.6, 8], [-10 + riderShift * 0.6, 8], [-15 + riderShift, -6],
    ], "#101b2a", "#6689a8", 1.3);
    drawPolygon(ctx, [[-16 + riderShift, -17], [-11 + riderShift, -21], [-8 + riderShift, -14], [-14 + riderShift, -10]], "#00aeef", "#bceeff", 0.9);
    drawPolygon(ctx, [[16 + riderShift, -17], [11 + riderShift, -21], [8 + riderShift, -14], [14 + riderShift, -10]], "#00aeef", "#bceeff", 0.9);
    drawPolygon(ctx, [
        [-4.5 + riderShift, -15], [4.5 + riderShift, -15], [6 + riderShift * 0.8, 3], [0 + riderShift * 0.7, 9], [-6 + riderShift * 0.8, 3],
    ], "#00aeef", "#dff7ff", 1);

    // Tucked MotoGP racing helmet tinted to the player's deterministic avatar palette
    const hx = riderShift * 1.15;
    const helmetGrad = ctx.createLinearGradient(hx - 10, -36, hx + 10, -14);
    helmetGrad.addColorStop(0, helmetPalette.highlight);
    helmetGrad.addColorStop(1, helmetPalette.accent);
    drawPolygon(ctx, [
        [hx - 6.5, -34], [hx, -37], [hx + 6.5, -34], [hx + 10, -25],
        [hx + 8, -16], [hx, -13.5], [hx - 8, -16], [hx - 10, -25],
    ], helmetGrad, "#eefbff", 1.5);
    drawPolygon(ctx, [
        [hx - 6.5, -32], [hx, -35], [hx + 6.5, -32], [hx + 5.5, -27], [hx - 5.5, -27],
    ], "#071321", helmetPalette.highlight, 0.9);
    drawPolygon(ctx, [
        [hx - 5, -18], [hx + 5, -18], [hx + 3.5, -14.5], [hx - 3.5, -14.5],
    ], "#0c1f33", "#c8f2ff", 0.8);

    if (streakGlow > 0) {
        const flameLength = 14 + streakGlow * 28;
        ctx.globalAlpha = 0.42 + streakGlow * 0.5;
        ctx.shadowColor = "#54d4ff";
        ctx.shadowBlur = 14 + streakGlow * 18;
        drawPolygon(ctx, [[-5, CAR_REAR_EXTENT - 1], [5, CAR_REAR_EXTENT - 1], [0, CAR_REAR_EXTENT + flameLength]], "#00aeef", "#b8f6ff", 1.1);
        ctx.shadowBlur = 0;
        ctx.globalAlpha *= 0.92;
        drawPolygon(ctx, [[-2.8, CAR_REAR_EXTENT], [2.8, CAR_REAR_EXTENT], [0, CAR_REAR_EXTENT + flameLength * 0.66]], "#fff5cc");
    }
    ctx.restore();
    ctx.globalAlpha = 1;
}

function drawContactEffects(ctx: CanvasRenderingContext2D, effects: HighwayContactEffect[]): void {
    effects.forEach((effect) => {
        const progress = Math.min(1, effect.age / HIGHWAY_CONTACT_EFFECT_LIFETIME_SEC);
        if (progress >= 1) return;
        const color = effect.type === "pickup"
            ? "#70f3d0"
            : effect.type === "nearMiss"
                ? "#54d4ff"
                : effect.type === "drain"
                    ? "#ffbd55"
                    : "#ff536d";
        ctx.save();
        ctx.globalAlpha = 1 - progress;
        ctx.shadowColor = color;
        ctx.shadowBlur = 12 * (1 - progress);
        ctx.fillStyle = color;
        for (let index = 0; index < 8; index++) {
            const angle = index * Math.PI / 4;
            const speed = 28 + index % 3 * 12;
            const x = effect.x + Math.cos(angle) * speed * effect.age;
            const y = effect.y + Math.sin(angle) * speed * effect.age - effect.age * 12;
            const radius = (1.5 + index % 3 * 0.5) * (1 - progress);
            ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        }
        ctx.shadowBlur = 0;
        ctx.font = `italic 900 20px ${FONT_RACE}`;
        ctx.textAlign = "center";
        const label = effect.type === "pickup"
            ? `+${effect.points}`
            : effect.type === "nearMiss"
                ? `CLOSE +${effect.points}`
                : effect.type === "drain"
                    ? (effect.lostPoints > 0 ? `-${effect.lostPoints}` : "DRAIN")
                    : "WIPEOUT";
        ctx.fillText(label, effect.x, effect.y - effect.age * 42 - 12);
        ctx.restore();
    });
}

function drawHud(
    ctx: CanvasRenderingContext2D,
    state: HighwayState,
    compact: boolean,
    unitScale: number,
    height: number,
    options: HighwayRenderOptions
): void {
    const multiplier = getMultiplier(state.streak);
    const stageAccent = getStageAccent(state.stage);
    const multiplierAccent = multiplier >= 8 ? "#ff536d" : multiplier >= 5 ? "#ffd166" : "#70f3d0";
    const urgentFinish = state.timeRemaining > 0 && state.timeRemaining <= 8 && state.pendingPoints > 0;

    if (compact) {
        const scale = unitScale;
        const topY = 58 * scale;
        const rowH = 52 * scale;
        const margin = 12 * scale;
        const clockW = 116 * scale;
        const sideW = Math.min(114 * scale, (WIDTH - clockW - margin * 2 - 16 * scale) / 2);
        const kmh = getDisplayKmh(state.speed, state.streak);
        const clockAccent = urgentFinish ? "#ff536d" : state.timeRemaining <= 10 ? "#ffbd55" : stageAccent;
        const riskColor = urgentFinish ? "#ffd166" : state.pendingPoints > 0 ? "#70f3d0" : "#8ba4bd";

        // Top-Left Stage + Live KM/H Pill
        ctx.save();
        drawSkewPlate(ctx, margin, topY, sideW, rowH, 6 * scale, "rgba(7, 17, 30, 0.78)", stageAccent, 1.3 * scale);
        ctx.fillStyle = stageAccent;
        ctx.fillRect(margin + 5 * scale, topY + 6 * scale, 3 * scale, rowH - 12 * scale);
        ctx.fillStyle = "#9fb8d0";
        ctx.font = `italic 800 ${10 * scale}px ${FONT_RACE}`;
        ctx.fillText(`STAGE ${state.stage}/3`, margin + 14 * scale, topY + 18 * scale, sideW - 20 * scale);
        ctx.fillStyle = WHITE;
        ctx.font = `400 ${17 * scale}px ${FONT_DISPLAY}`;
        ctx.fillText(`${kmh}`, margin + 14 * scale, topY + 41 * scale, sideW - 44 * scale);
        ctx.fillStyle = "#8fb3cf";
        ctx.font = `700 ${8.5 * scale}px ${FONT_DATA}`;
        ctx.fillText("KM/H", margin + sideW - 30 * scale, topY + 40 * scale);
        ctx.restore();

        // Top-Center Oversized Arcade Race Clock
        ctx.save();
        drawSkewPlate(ctx, WIDTH / 2 - clockW / 2, topY - 2 * scale, clockW, rowH + 4 * scale, 6 * scale, "rgba(7, 17, 30, 0.86)", clockAccent, 1.8 * scale);
        ctx.textAlign = "center";
        ctx.fillStyle = urgentFinish ? "#ff9aa9" : "#8fb3cf";
        ctx.font = `italic 800 ${9.5 * scale}px ${FONT_RACE}`;
        ctx.fillText("TIME", WIDTH / 2 + 2 * scale, topY + 12 * scale);
        ctx.fillStyle = urgentFinish ? "#ff536d" : state.timeRemaining <= 10 ? "#ffd166" : WHITE;
        ctx.shadowColor = clockAccent;
        ctx.shadowBlur = (urgentFinish ? 12 : 6) * scale;
        ctx.font = `400 ${26 * scale}px ${FONT_DISPLAY}`;
        ctx.fillText(`${state.timeRemaining.toFixed(1)}`, WIDTH / 2 + 2 * scale, topY + 42 * scale);
        ctx.shadowBlur = 0;
        ctx.textAlign = "left";
        ctx.restore();

        // Top-Right Vault Score Pill
        ctx.save();
        const rightX = WIDTH - margin - sideW;
        drawSkewPlate(ctx, rightX, topY, sideW, rowH, 6 * scale, "rgba(7, 17, 30, 0.78)", "rgba(84, 212, 255, 0.6)", 1.3 * scale);
        ctx.textAlign = "right";
        ctx.fillStyle = "#9fb8d0";
        ctx.font = `italic 800 ${10 * scale}px ${FONT_RACE}`;
        ctx.fillText("SAVED POINTS", WIDTH - margin - 12 * scale, topY + 18 * scale);
        ctx.fillStyle = WHITE;
        ctx.font = `400 ${19 * scale}px ${FONT_DISPLAY}`;
        ctx.fillText(String(state.totalScore), WIDTH - margin - 12 * scale, topY + 42 * scale, sideW - 22 * scale);
        ctx.textAlign = "left";
        ctx.restore();

        // Compact Floating At-Risk + Multiplier Reactor Strip
        ctx.save();
        const pillW = Math.min(248 * scale, WIDTH - margin * 2);
        const pillH = 34 * scale;
        const pillX = (WIDTH - pillW) / 2;
        const pillY = topY + rowH + 8 * scale;
        drawSkewPlate(
            ctx,
            pillX,
            pillY,
            pillW,
            pillH,
            6 * scale,
            "rgba(7, 17, 30, 0.76)",
            state.pendingPoints > 0 ? riskColor : "rgba(130, 165, 195, 0.3)",
            1.2 * scale
        );
        ctx.fillStyle = "#8fb3cf";
        ctx.font = `italic 800 ${10 * scale}px ${FONT_RACE}`;
        ctx.fillText("POINTS AT RISK", pillX + 16 * scale, pillY + 21 * scale);
        ctx.fillStyle = riskColor;
        ctx.shadowColor = riskColor;
        ctx.shadowBlur = state.pendingPoints > 0 ? 8 * scale : 0;
        ctx.font = `400 ${18 * scale}px ${FONT_DISPLAY}`;
        ctx.fillText(String(state.pendingPoints), pillX + 108 * scale, pillY + 23 * scale, pillW * 0.44);
        ctx.shadowBlur = 0;

        ctx.textAlign = "right";
        ctx.fillStyle = multiplierAccent;
        ctx.shadowColor = multiplierAccent;
        ctx.shadowBlur = multiplier >= 3 ? 8 * scale : 0;
        ctx.font = `400 ${18 * scale}px ${FONT_DISPLAY}`;
        ctx.fillText(`${multiplier}x`, pillX + pillW - 14 * scale, pillY + 23 * scale);
        ctx.shadowBlur = 0;
        ctx.textAlign = "left";

        // Multiplier heat bar along bottom edge of reactor strip
        const barW = pillW - 28 * scale;
        ctx.fillStyle = "rgba(159, 184, 208, 0.18)";
        ctx.fillRect(pillX + 14 * scale, pillY + pillH - 4 * scale, barW, 2.5 * scale);
        ctx.fillStyle = multiplierAccent;
        ctx.fillRect(pillX + 14 * scale, pillY + pillH - 4 * scale, barW * Math.min(1, state.streak / 8), 2.5 * scale);
        ctx.restore();

        // Subtle translucent edge steer chevrons (non-blocking touch cue)
        ctx.save();
        const chevronY = height * 0.68;
        ctx.strokeStyle = "rgba(186, 224, 248, 0.22)";
        ctx.lineWidth = 2.2 * scale;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(26 * scale, chevronY - 12 * scale);
        ctx.lineTo(16 * scale, chevronY);
        ctx.lineTo(26 * scale, chevronY + 12 * scale);
        ctx.moveTo(WIDTH - 26 * scale, chevronY - 12 * scale);
        ctx.lineTo(WIDTH - 16 * scale, chevronY);
        ctx.lineTo(WIDTH - 26 * scale, chevronY + 12 * scale);
        ctx.stroke();
        ctx.restore();
        return;
    }

    const topY = 50;
    const stageName = HIGHWAY_STAGE_NAMES[state.stage] ?? "STRATOS RUSH";

    // Top-Left Skewed Stage Plate
    ctx.save();
    drawSkewPlate(ctx, 20, topY, 246, 56, 12, "rgba(7, 17, 30, 0.82)", stageAccent, 1.5);
    ctx.fillStyle = stageAccent;
    ctx.fillRect(28, topY + 6, 4, 44);
    ctx.fillStyle = "#9fb8d0";
    ctx.font = `italic 800 13px ${FONT_RACE}`;
    ctx.fillText(`STAGE ${state.stage} / 3`, 42, topY + 21);
    ctx.fillStyle = WHITE;
    ctx.font = `italic 900 20px ${FONT_RACE}`;
    ctx.fillText(stageName, 42, topY + 41, 210);
    for (let s = 1; s <= 3; s++) {
        ctx.fillStyle = s <= state.stage ? stageAccent : "rgba(159, 184, 208, 0.22)";
        ctx.fillRect(42 + (s - 1) * 68, topY + 47, 60, 4);
    }
    ctx.restore();

    // Top-Center Arcade Race Clock
    ctx.save();
    const clockAccent = urgentFinish ? "#ff536d" : state.timeRemaining <= 10 ? "#ffbd55" : stageAccent;
    drawSkewPlate(ctx, WIDTH / 2 - 74, topY - 2, 148, 60, 10, "rgba(7, 17, 30, 0.88)", clockAccent, 2);
    ctx.textAlign = "center";
    ctx.fillStyle = urgentFinish ? "#ff9aa9" : "#8fb3cf";
    ctx.font = `italic 800 11px ${FONT_RACE}`;
    ctx.fillText("TIME", WIDTH / 2 + 4, topY + 13);
    ctx.fillStyle = urgentFinish ? "#ff536d" : state.timeRemaining <= 10 ? "#ffd166" : WHITE;
    ctx.shadowColor = clockAccent;
    ctx.shadowBlur = urgentFinish ? 14 : 8;
    ctx.font = `400 32px ${FONT_DISPLAY}`;
    ctx.fillText(`${state.timeRemaining.toFixed(1)}`, WIDTH / 2 + 4, topY + 46);
    ctx.shadowBlur = 0;
    ctx.textAlign = "left";
    ctx.restore();

    // Top-Right Vault Score Plate + Live Target Chaser
    ctx.save();
    drawSkewPlate(ctx, WIDTH - 278, topY, 246, 56, 12, "rgba(7, 17, 30, 0.82)", "rgba(84, 212, 255, 0.65)", 1.5);
    ctx.fillStyle = "#8fb3cf";
    ctx.font = `italic 800 12px ${FONT_RACE}`;
    ctx.fillText("SAVED POINTS", WIDTH - 256, topY + 18);
    ctx.fillStyle = WHITE;
    ctx.font = `400 26px ${FONT_DISPLAY}`;
    ctx.fillText(String(state.totalScore), WIDTH - 256, topY + 45, 130);
    if (options.targetChaser) {
        const chaser = options.targetChaser;
        ctx.textAlign = "right";
        ctx.fillStyle = "#70f3d0";
        ctx.font = `800 11px ${FONT_DATA}`;
        ctx.fillText(`BEAT #${chaser.rank}`, WIDTH - 36, topY + 21);
        ctx.fillStyle = "#d8efff";
        ctx.font = `italic 800 13px ${FONT_RACE}`;
        ctx.fillText(`${chaser.tag} · ${chaser.score}`, WIDTH - 36, topY + 41, 118);
        ctx.textAlign = "left";
    }
    ctx.restore();

    // Bottom-Left Vault Reactor (AT-RISK + MULTIPLIER)
    const bottomY = height - 92;
    ctx.save();
    const riskColor = urgentFinish ? "#ffd166" : state.pendingPoints > 0 ? "#70f3d0" : "#8ba4bd";
    drawSkewPlate(ctx, 20, bottomY, 224, 68, 12, "rgba(7, 17, 30, 0.86)", state.pendingPoints > 0 ? riskColor : "rgba(130, 165, 195, 0.35)", 1.5);
    ctx.fillStyle = "#8fb3cf";
    ctx.font = `italic 800 12px ${FONT_RACE}`;
    ctx.fillText("POINTS AT RISK", 38, bottomY + 19);
    ctx.fillStyle = riskColor;
    ctx.shadowColor = riskColor;
    ctx.shadowBlur = state.pendingPoints > 0 ? 10 : 0;
    ctx.font = `400 28px ${FONT_DISPLAY}`;
    ctx.fillText(String(state.pendingPoints), 38, bottomY + 49, 120);
    ctx.shadowBlur = 0;

    // Multiplier Badge on right side of reactor plate
    ctx.textAlign = "right";
    ctx.fillStyle = "#8fb3cf";
    ctx.font = `italic 800 11px ${FONT_RACE}`;
    ctx.fillText("MULT", 232, bottomY + 18);
    ctx.fillStyle = multiplierAccent;
    ctx.shadowColor = multiplierAccent;
    ctx.shadowBlur = multiplier >= 3 ? 10 : 0;
    ctx.font = `400 26px ${FONT_DISPLAY}`;
    ctx.fillText(`${multiplier}x`, 232, bottomY + 47);
    ctx.shadowBlur = 0;
    ctx.textAlign = "left";

    // Multiplier heat bar
    ctx.fillStyle = "rgba(159, 184, 208, 0.2)";
    ctx.fillRect(36, bottomY + 57, 192, 5);
    ctx.fillStyle = multiplierAccent;
    ctx.fillRect(36, bottomY + 57, 192 * Math.min(1, state.streak / 8), 5);
    ctx.restore();

    // Bottom-Right Digital Speedometer & Curved RPM / Boost Tachometer
    const kmh = getDisplayKmh(state.speed, state.streak);
    const gear = getGear(kmh);
    const rpmNorm = Math.max(0.14, Math.min(1, (kmh - 160) / 300));
    const gaugeCx = WIDTH - 94;
    const gaugeCy = height - 46;
    const gaugeRadius = 52;
    const startAngle = Math.PI * 0.88;
    const endAngle = Math.PI * 2.08;
    const sweepEnd = startAngle + (endAngle - startAngle) * rpmNorm;
    const rpmColor = rpmNorm > 0.82 ? "#ff536d" : rpmNorm > 0.56 ? "#ffd166" : stageAccent;

    ctx.save();
    drawSkewPlate(ctx, WIDTH - 204, bottomY, 184, 68, 12, "rgba(7, 17, 30, 0.86)", rpmColor, 1.5);
    drawArcStroke(ctx, gaugeCx, gaugeCy, gaugeRadius, startAngle, endAngle, "rgba(159, 184, 208, 0.22)", 6, 20);
    ctx.shadowColor = rpmColor;
    ctx.shadowBlur = 10;
    drawArcStroke(ctx, gaugeCx, gaugeCy, gaugeRadius, startAngle, sweepEnd, rpmColor, 6, 20);
    ctx.shadowBlur = 0;

    ctx.textAlign = "center";
    ctx.fillStyle = WHITE;
    ctx.font = `400 26px ${FONT_DISPLAY}`;
    ctx.fillText(String(kmh), gaugeCx, gaugeCy + 5);
    ctx.fillStyle = "#8fb3cf";
    ctx.font = `700 10px ${FONT_DATA}`;
    ctx.fillText("KM/H", gaugeCx, gaugeCy + 20);

    // Gear indicator badge
    ctx.fillStyle = rpmColor;
    ctx.font = `italic 900 14px ${FONT_RACE}`;
    ctx.fillText(`G${gear}`, WIDTH - 174, bottomY + 45);
    ctx.fillStyle = "#8fb3cf";
    ctx.font = `700 9px ${FONT_DATA}`;
    ctx.fillText("GEAR", WIDTH - 174, bottomY + 28);
    ctx.textAlign = "left";
    ctx.restore();
}

function drawRiskMarquee(
    ctx: CanvasRenderingContext2D,
    state: HighwayState,
    nowSec: number,
    compact: boolean,
    unitScale: number,
    roadTop: number,
    demoMode: boolean
): void {
    const multiplier = getMultiplier(state.streak);
    const urgentFinish = !demoMode && state.timeRemaining > 0 && state.timeRemaining <= 8 && state.pendingPoints > 0;
    if (urgentFinish || state.transitionRemaining > 0) {
        return;
    }

    let text = "";
    let border = "#70f3d0";
    let fill = "rgba(6, 18, 32, 0.86)";
    let textColor = "#effff9";
    let pulse = 1;

    if ((state.wipeoutFlash ?? 0) > 0 && (state.lastWipedPoints ?? 0) > 0) {
        text = `STACK LOST · -${state.lastWipedPoints}`;
        border = "#ff536d";
        fill = "rgba(42, 10, 22, 0.9)";
        textColor = "#ffdce2";
        pulse = Math.min(1, (state.wipeoutFlash ?? 0) * 1.6);
    } else if (state.bankingFlash > 0 && (state.lastBankedPoints ?? 0) > 0) {
        text = `SAVED +${state.lastBankedPoints}`;
        border = "#70f3d0";
        fill = "rgba(7, 34, 34, 0.9)";
        textColor = "#d9fff4";
        pulse = Math.min(1, state.bankingFlash * 1.7);
    } else if (state.pendingPoints > 0 && multiplier >= 3) {
        const isRedline = multiplier >= 8;
        text = isRedline
            ? `${multiplier}x · ${state.pendingPoints} AT RISK · SAVE OR LOSE`
            : `${multiplier}x · ${state.pendingPoints} AT RISK`;
        border = isRedline ? "#ff536d" : multiplier >= 5 ? "#ffd166" : "#70f3d0";
        fill = isRedline ? "rgba(40, 10, 22, 0.88)" : "rgba(7, 19, 34, 0.86)";
        textColor = isRedline ? "#ffe6ea" : multiplier >= 5 ? "#fff4d2" : "#e5fff7";
        if (isRedline) {
            pulse = 0.82 + (Math.sin(nowSec * 11) + 1) * 0.09;
        }
    } else if (!demoMode && state.pendingPoints > 0 && state.cashOuts === 0) {
        text = compact ? "TAP SAVE POINTS" : "PRESS SPACE TO SAVE POINTS";
        border = "#70f3d0";
        fill = "rgba(6, 26, 36, 0.9)";
        textColor = "#d9fff4";
    }

    if (!text) return;

    const scale = compact ? unitScale : 1;
    const pillH = (compact ? 26 : 28) * scale;
    const pillW = Math.min(WIDTH - 36 * scale, (text.length > 22 ? 368 : 264) * scale);
    const pillX = (WIDTH - pillW) / 2;
    const pillY = demoMode
        ? (compact ? roadTop - 36 * scale : Math.max(54, roadTop - 36))
        : (compact ? roadTop + 8 * scale : Math.max(108, roadTop - 6));

    ctx.save();
    ctx.globalAlpha = pulse;
    drawSkewPlate(ctx, pillX, pillY, pillW, pillH, 8 * scale, fill, border, 1.6 * scale);
    ctx.textAlign = "center";
    ctx.shadowColor = border;
    ctx.shadowBlur = 10 * scale;
    ctx.fillStyle = textColor;
    ctx.font = `400 ${(compact ? 13.5 : 15.5) * scale}px ${FONT_DISPLAY}`;
    ctx.fillText(text, WIDTH / 2 + 3 * scale, pillY + pillH * 0.71, pillW - 22 * scale);
    ctx.shadowBlur = 0;
    ctx.textAlign = "left";
    ctx.restore();
}

export function renderHighway(
    ctx: CanvasRenderingContext2D,
    state: HighwayState,
    nowSec: number,
    compact: boolean,
    height = HEIGHT,
    unitScale = 1,
    effects: HighwayContactEffect[] = [],
    options: HighwayRenderOptions = {}
): void {
    const roadTop = getRoadTop(height);
    ctx.clearRect(0, 0, WIDTH, height);
    drawStadium(ctx, nowSec, height, roadTop, unitScale, state);
    if (!options.demoMode && state.timeRemaining <= 10 && state.timeRemaining > 0) {
        const pulse = 0.025 + (Math.sin(nowSec * 5) + 1) * 0.018;
        ctx.fillStyle = `rgba(0, 174, 239, ${pulse})`;
        ctx.fillRect(0, 0, WIDTH, height);
    }

    const speedEnergy = getSpeedProgress(state.speed);
    const speedRumble = speedEnergy > 0.55 ? (speedEnergy - 0.55) * 2.2 : 0;
    ctx.save();
    ctx.translate(
        Math.sin(nowSec * 43) * state.shake + Math.sin(nowSec * 53) * speedRumble * 0.45,
        Math.cos(nowSec * 37) * state.shake * 0.4 + Math.cos(nowSec * 61) * speedRumble
    );
    drawRoad(ctx, state, nowSec, height, roadTop, unitScale);
    [...state.entities].sort((a, b) => a.depth - b.depth)
        .forEach((entity) => drawEntity(ctx, entity, height));
    if (state.vehicle === "bike") {
        drawSuperbike(ctx, state, height, options.playerName ?? "RACER");
    } else {
        drawCar(ctx, state, height);
    }
    drawContactEffects(ctx, effects);
    if (state.bankingFlash > 0) {
        ctx.globalAlpha = Math.min(0.65, state.bankingFlash);
        ctx.fillStyle = "#70f3d0";
        ctx.fillRect(0, roadTop * 1.01, WIDTH, 4 * unitScale);
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    drawRiskMarquee(ctx, state, nowSec, compact, unitScale, roadTop, Boolean(options.demoMode));

    if (options.demoMode) {
        return;
    }

    drawHud(ctx, state, compact, unitScale, height, options);
    if (state.transitionRemaining > 0) {
        const alpha = Math.min(1, state.transitionRemaining * 2);
        const accent = getStageAccent(state.stage);
        const centerX = WIDTH / 2;
        const centerY = roadTop + (height - roadTop) * 0.12 + (compact ? 46 * unitScale : 48);
        const lineWidth = compact ? WIDTH - 54 * unitScale : 460;
        const lineX = centerX - lineWidth / 2;
        const enterProgress = 1 - state.transitionRemaining / 2.4;
        const sweepX = lineX + (lineWidth + 120 * unitScale) * enterProgress - 60 * unitScale;
        ctx.globalAlpha = alpha * 0.65;
        ctx.fillStyle = accent;
        ctx.fillRect(lineX, centerY - 26 * unitScale, lineWidth, Math.max(2, 2 * unitScale));
        ctx.fillRect(lineX, centerY + 28 * unitScale, lineWidth, Math.max(2, 2 * unitScale));
        ctx.globalAlpha = alpha * 0.22;
        ctx.fillRect(sweepX, centerY - 30 * unitScale, 76 * unitScale, 62 * unitScale);
        ctx.globalAlpha = alpha;
        ctx.shadowColor = accent;
        ctx.shadowBlur = 18 * unitScale;
        ctx.fillStyle = WHITE;
        ctx.font = `400 ${compact ? 18 * unitScale : 28}px ${FONT_DISPLAY}`;
        ctx.textAlign = "center";
        ctx.fillText(state.transitionText, centerX, centerY + 10 * unitScale + (1 - alpha) * 10 * unitScale, WIDTH - 36 * unitScale);
        ctx.textAlign = "left";
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    } else if (state.timeRemaining > 0 && state.timeRemaining <= 8 && state.pendingPoints > 0) {
        const pulse = 0.58 + (Math.sin(nowSec * 14) + 1) * 0.21;
        const centerX = WIDTH / 2;
        const centerY = roadTop + (height - roadTop) * 0.11 + (compact ? 42 * unitScale : 44);
        const lineWidth = compact ? WIDTH - 44 * unitScale : 560;
        const lineX = centerX - lineWidth / 2;
        ctx.save();
        ctx.globalAlpha = pulse * 0.42;
        ctx.fillStyle = "#2b0d18";
        ctx.fillRect(lineX, centerY - 26 * unitScale, lineWidth, 54 * unitScale);
        // Checkered flag accent strip
        const checkSize = 10 * unitScale;
        const checks = Math.floor(lineWidth / checkSize);
        ctx.globalAlpha = pulse * 0.9;
        for (let c = 0; c < checks; c++) {
            ctx.fillStyle = c % 2 === 0 ? "#ff536d" : "#ffd166";
            ctx.fillRect(lineX + c * checkSize, centerY - 28 * unitScale, checkSize, 3 * unitScale);
            ctx.fillStyle = c % 2 === 0 ? "#ffd166" : "#ff536d";
            ctx.fillRect(lineX + c * checkSize, centerY + 27 * unitScale, checkSize, 3 * unitScale);
        }
        ctx.globalAlpha = 1;
        ctx.shadowColor = "#ff536d";
        ctx.shadowBlur = 16 * unitScale;
        ctx.fillStyle = "#fff5d6";
        ctx.font = `400 ${compact ? 15 * unitScale : 21}px ${FONT_DISPLAY}`;
        ctx.textAlign = "center";
        ctx.fillText(
            `FINISH IN ${Math.ceil(state.timeRemaining)}s. SAVE ${state.pendingPoints} NOW!`,
            centerX,
            centerY + 2 * unitScale,
            WIDTH - 32 * unitScale
        );
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#ff9aa9";
        ctx.font = `700 ${compact ? 10 * unitScale : 12}px ${FONT_DATA}`;
        ctx.fillText("POINTS AT RISK ARE LOST AT 0.0s", centerX, centerY + 20 * unitScale, WIDTH - 40 * unitScale);
        ctx.restore();
    }
}