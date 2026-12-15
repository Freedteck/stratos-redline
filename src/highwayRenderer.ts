import { HIGHWAY_STAGE_NAMES, type HighwayEntity, type HighwayState } from "./highway";
import {
    BIKE_HALF_WIDTH,
    CAR_FRONT_EXTENT,
    CAR_HALF_WIDTH,
    CAR_REAR_EXTENT,
    HIGHWAY_DEFAULT_HEIGHT,
    HIGHWAY_WIDTH,
    VEHICLE_SPECS,
    getRoadTop,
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

function getDisplayKmh(speed: number, streak: number): number {
    const speedNorm = Math.max(0, Math.min(1, (speed - 320) / 630));
    const boostBonus = Math.min(28, streak * 3.5);
    return Math.round(160 + speedNorm * 220 + boostBonus);
}

function getGear(kmh: number): number {
    if (kmh >= 355) return 6;
    if (kmh >= 310) return 5;
    if (kmh >= 265) return 4;
    if (kmh >= 225) return 3;
    if (kmh >= 190) return 2;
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
    ctx.fillStyle = "#0b1b2c";
    ctx.fillRect(0, 0, WIDTH, height);
    ctx.fillStyle = "#112a40";
    ctx.fillRect(0, roadTop * 0.73, WIDTH, roadTop * 0.27);
    ctx.fillStyle = "#18344b";
    ctx.fillRect(0, roadTop * 0.83, WIDTH, roadTop * 0.17);

    ctx.fillStyle = "#081522";
    for (let i = 0; i < 17; i++) {
        const x = i * 61 - 8;
        const buildingWidth = (26 + (i * 13) % 25) * unitScale;
        const buildingHeight = (15 + (i * 17) % 28) * unitScale;
        const y = roadTop * 0.91 - buildingHeight;
        ctx.fillRect(x, y, buildingWidth, buildingHeight);
        ctx.fillStyle = i % 3 === 0 ? "rgba(0, 174, 239, 0.5)" : "rgba(197, 232, 249, 0.3)";
        for (let windowRow = 0; windowRow < 3; windowRow++) {
            ctx.fillRect(x + 5 * unitScale, y + (4 + windowRow * 7) * unitScale, 2 * unitScale, 2 * unitScale);
            ctx.fillRect(x + 13 * unitScale, y + (4 + windowRow * 7) * unitScale, 2 * unitScale, 2 * unitScale);
        }
        ctx.fillStyle = "#081522";
    }
    ctx.fillStyle = "#10263a";
    ctx.fillRect(0, roadTop * 0.91, WIDTH, roadTop * 0.09);
    ctx.strokeStyle = "rgba(93, 186, 220, 0.4)";
    ctx.lineWidth = 2 * unitScale;
    ctx.beginPath();
    ctx.moveTo(0, roadTop * 0.78);
    ctx.lineTo(WIDTH * 0.2, roadTop * 0.7);
    ctx.lineTo(WIDTH * 0.5, roadTop * 0.67);
    ctx.lineTo(WIDTH * 0.8, roadTop * 0.7);
    ctx.lineTo(WIDTH, roadTop * 0.78);
    ctx.stroke();

    for (let side = 0; side < 2; side++) {
        const xStart = side === 0 ? 0 : WIDTH - 206;
        for (let i = 0; i < 13; i++) {
            const light = (i + Math.floor(nowSec * 5)) % 4 === 0;
            ctx.fillStyle = light ? (streakGlow > 0.65 ? WHITE : accent) : (i % 3 === 0 ? "#1680a7" : "#37627b");
            ctx.fillRect(
                xStart + i * 16 * unitScale,
                roadTop * (0.87 + (i % 2) * 0.025),
                5 * unitScale,
                3 * unitScale
            );
        }
    }

    ctx.globalAlpha = 0.14 + streakGlow * 0.18;
    ctx.fillStyle = accent;
    ctx.fillRect(0, roadTop * 0.985, WIDTH, (2 + streakGlow * 2.5) * unitScale);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(180, 214, 238, 0.72)";
    ctx.font = `800 ${10.5 * unitScale}px ${FONT_RACE}`;
    ctx.textAlign = "center";
    ctx.fillText("STRATOS REDLINE ARENA  //  CLOUD9 × JETBRAINS", WIDTH / 2, roadTop * 0.78);
    ctx.textAlign = "left";
}

function drawRoad(
    ctx: CanvasRenderingContext2D,
    state: HighwayState,
    nowSec: number,
    height: number,
    roadTop: number,
    unitScale: number
): void {
    const stageAccent = getStageAccent(state.stage);
    const roadLength = height - roadTop;
    const topLeft = (WIDTH - roadWidthAt(0)) / 2;
    const bottomLeft = (WIDTH - roadWidthAt(1)) / 2;
    drawPolygon(ctx, [
        [topLeft, roadTop],
        [WIDTH - topLeft, roadTop],
        [WIDTH - bottomLeft, height],
        [bottomLeft, height],
    ], "#111e2c", "#31465b", 2);

    for (let lane = 0; lane < 3; lane++) {
        const leftAtTop = WIDTH / 2 + (lane - 1.5) * roadWidthAt(0) / 3;
        const rightAtTop = WIDTH / 2 + (lane - 0.5) * roadWidthAt(0) / 3;
        const leftAtBottom = WIDTH / 2 + (lane - 1.5) * roadWidthAt(1) / 3;
        const rightAtBottom = WIDTH / 2 + (lane - 0.5) * roadWidthAt(1) / 3;
        drawPolygon(ctx, [
            [leftAtTop, roadTop], [rightAtTop, roadTop], [rightAtBottom, height], [leftAtBottom, height],
        ], lane === 1 ? "rgba(114, 157, 190, 0.035)" : "rgba(3, 10, 18, 0.12)");
    }

    const curbColorA = state.stage >= 3 ? "#ff536d" : stageAccent;
    const curbColorB = "#e8f4fc";
    const curbSegments = 14;
    const curbScroll = (state.roadOffset / 110) % 2;
    for (let i = 0; i < curbSegments; i++) {
        const d0 = i / curbSegments;
        const d1 = (i + 1) / curbSegments;
        const y0 = roadTop + d0 * roadLength;
        const y1 = roadTop + d1 * roadLength;
        const left0 = (WIDTH - roadWidthAt(d0)) / 2;
        const left1 = (WIDTH - roadWidthAt(d1)) / 2;
        const w0 = 6 + d0 * 11;
        const w1 = 6 + d1 * 11;
        const isStripeA = Math.floor(i - curbScroll + curbSegments * 2) % 2 === 0;
        const curbFill = isStripeA ? curbColorA : curbColorB;
        drawPolygon(ctx, [
            [left0 - w0, y0], [left0, y0], [left1, y1], [left1 - w1, y1],
        ], curbFill);
        drawPolygon(ctx, [
            [WIDTH - left0, y0], [WIDTH - left0 + w0, y0], [WIDTH - left1 + w1, y1], [WIDTH - left1, y1],
        ], curbFill);
    }

    const chevronScroll = (state.roadOffset / 240) % 1;
    for (let i = 0; i < 4; i++) {
        const depth = (i / 4 + chevronScroll) % 1;
        if (depth < 0.08 || depth > 0.92) continue;
        const y = roadTop + depth * roadLength;
        const halfW = (10 + depth * 32) * unitScale;
        const h = (4 + depth * 12) * unitScale;
        ctx.strokeStyle = stageAccent;
        ctx.globalAlpha = 0.08 + depth * 0.16;
        ctx.lineWidth = (1.5 + depth * 2) * unitScale;
        ctx.beginPath();
        ctx.moveTo(WIDTH / 2 - halfW, y + h);
        ctx.lineTo(WIDTH / 2, y);
        ctx.lineTo(WIDTH / 2 + halfW, y + h);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const gantryDepth = (state.roadOffset / 920) % 1;
    if (gantryDepth > 0.04 && gantryDepth < 0.88) {
        const gy = roadTop + gantryDepth * roadLength;
        const halfRoad = roadWidthAt(gantryDepth) / 2;
        const postOffset = halfRoad + (14 + gantryDepth * 30);
        const beamHeight = (36 + gantryDepth * 140) * unitScale;
        const beamY = gy - beamHeight;
        const postWidth = (2.5 + gantryDepth * 6.5) * unitScale;
        ctx.save();
        ctx.globalAlpha = 0.22 + gantryDepth * 0.55;
        ctx.fillStyle = "#162c42";
        ctx.fillRect(WIDTH / 2 - postOffset - postWidth, beamY, postWidth, beamHeight);
        ctx.fillRect(WIDTH / 2 + postOffset, beamY, postWidth, beamHeight);
        ctx.fillRect(WIDTH / 2 - postOffset - postWidth, beamY, (postOffset + postWidth) * 2, (4 + gantryDepth * 6) * unitScale);
        ctx.fillStyle = stageAccent;
        ctx.shadowColor = stageAccent;
        ctx.shadowBlur = 10 * gantryDepth;
        for (const frac of [-0.55, 0, 0.55]) {
            const lampW = (10 + gantryDepth * 26) * unitScale;
            const lampH = (2 + gantryDepth * 4) * unitScale;
            ctx.fillRect(WIDTH / 2 + frac * halfRoad - lampW / 2, beamY + (3 + gantryDepth * 4) * unitScale, lampW, lampH);
        }
        ctx.restore();
    }

    const phase = state.roadOffset % 150;
    for (const boundary of [1, 2]) {
        for (let depth = -phase / 150; depth < 1; depth += 0.17) {
            if (depth < 0) continue;
            const y = roadTop + depth * roadLength;
            const x = WIDTH / 2 + (boundary - 1.5) * roadWidthAt(depth) / 3;
            const dashHeight = (4 + depth * 24) * unitScale;
            const dashWidth = (1.5 + depth * 4) * unitScale;
            ctx.fillStyle = `rgba(222, 239, 250, ${0.22 + depth * 0.66})`;
            ctx.fillRect(x - dashWidth / 2, y, dashWidth, dashHeight);
        }
    }

    const streakEnergy = Math.min(1, state.streak / 10);
    const speedEnergy = Math.max(0, (state.speed - 320) / 630);
    const lineCount = 5 + Math.round(12 * Math.max(speedEnergy, streakEnergy));
    for (let i = 0; i < lineCount; i++) {
        const x = ((i * 197 + 29) % WIDTH);
        const side = x < WIDTH / 2 ? -1 : 1;
        const y = roadTop + ((nowSec * (95 + state.speed * 0.23) + i * 61) % roadLength);
        const depth = (y - roadTop) / roadLength;
        const edge = WIDTH / 2 + side * roadWidthAt(depth) * 0.53;
        const len = (9 + speedEnergy * 35 + streakEnergy * 24) * unitScale;
        ctx.globalAlpha = 0.15 + Math.max(speedEnergy, streakEnergy) * 0.55;
        ctx.strokeStyle = i % 3 === 0 ? WHITE : stageAccent;
        ctx.lineWidth = (1 + depth * 1.4) * unitScale;
        ctx.beginPath();
        ctx.moveTo(edge, y);
        ctx.lineTo(edge - side * len, y + len * 0.6);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.strokeStyle = stageAccent;
    ctx.lineWidth = 2.5 * unitScale;
    ctx.globalAlpha = 0.62 + streakEnergy * 0.25;
    ctx.shadowColor = stageAccent;
    ctx.shadowBlur = (7 + streakEnergy * 8) * unitScale;
    ctx.beginPath();
    ctx.moveTo(topLeft - 7, roadTop);
    ctx.lineTo(bottomLeft - 15, height);
    ctx.moveTo(WIDTH - topLeft + 7, roadTop);
    ctx.lineTo(WIDTH - bottomLeft + 15, height);
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < 9; i++) {
        const depth = ((i / 9 + (state.roadOffset / 650) % 1) % 1);
        const y = roadTop + depth * roadLength;
        const roadHalf = roadWidthAt(depth) / 2;
        const size = (2 + depth * 12) * unitScale;
        for (const direction of [-1, 1]) {
            const x = WIDTH / 2 + direction * (roadHalf + 18 + depth * 24);
            ctx.fillStyle = "#334b60";
            ctx.fillRect(x - size * 0.28, y - size * 2, size * 0.56, size * 2);
            ctx.fillStyle = "#607d94";
            ctx.fillRect(x - size * 0.52, y - size * 2.3, size * 1.04, size * 0.5);
            ctx.fillStyle = "rgba(0, 174, 239, 0.32)";
            ctx.fillRect(x - size * 0.12, y - size * 1.85, size * 0.24, size * 1.55);
            ctx.fillStyle = i % 2 === 0 ? "#89e7ff" : "#f1f8ff";
            ctx.fillRect(x - size * 0.62, y - size * 2.5, size * 1.24, size * 0.72);
        }
    }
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

    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 7 + depth * 12;
    ctx.fillStyle = color;
    if (entity.type === "core") {
        drawPolygon(ctx, [[x, y - size], [x + size * 0.72, y], [x, y + size], [x - size * 0.72, y]], color, "#e5ffff", Math.max(1, depth * 2));
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x - 2, y - size * 0.45, 4, size * 0.9);
    } else if (entity.type === "drain") {
        drawPolygon(ctx, [[x - size * 0.75, y - size * 0.55], [x + size * 0.75, y - size * 0.55], [x + size, y + size * 0.55], [x - size, y + size * 0.55]], color, "#fff0d4", Math.max(1, depth * 2));
        ctx.fillStyle = "#172236";
        ctx.font = `900 ${Math.max(10, size)}px ${FONT_DISPLAY}`;
        ctx.textAlign = "center";
        ctx.fillText("!", x, y + size * 0.28);
    } else {
        drawPolygon(ctx, [[x, y - size], [x + size * 0.85, y - size * 0.25], [x + size * 0.5, y + size], [x - size * 0.5, y + size], [x - size * 0.85, y - size * 0.25]], color, "#ffe0e4", Math.max(1, depth * 2));
        ctx.strokeStyle = "#311d2b";
        ctx.lineWidth = Math.max(1.5, depth * 3);
        ctx.beginPath();
        ctx.moveTo(x - size * 0.35, y - size * 0.35);
        ctx.lineTo(x + size * 0.35, y + size * 0.35);
        ctx.moveTo(x + size * 0.35, y - size * 0.35);
        ctx.lineTo(x - size * 0.35, y + size * 0.35);
        ctx.stroke();
    }
    ctx.restore();
}

function drawCar(ctx: CanvasRenderingContext2D, state: HighwayState, height: number): void {
    const projection = projectCar(state.carPosition, height);
    const { x, y, size } = projection;
    const streakGlow = Math.min(1, state.streak / 8);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(state.steering * -0.075);
    ctx.scale(size, size);
    ctx.shadowColor = streakGlow > 0 ? BLUE : "rgba(0, 174, 239, 0.35)";
    ctx.shadowBlur = 9 + streakGlow * 24;

    drawPolygon(ctx, [
        [-39, 8], [-32, 3], [-26, 10], [-27, 31], [-36, CAR_REAR_EXTENT - 3], [-42, 27],
    ], "#080e17", "#53677a", 1.5);
    drawPolygon(ctx, [
        [39, 8], [32, 3], [26, 10], [27, 31], [36, CAR_REAR_EXTENT - 3], [42, 27],
    ], "#080e17", "#53677a", 1.5);
    drawPolygon(ctx, [[-34, 24], [-25, 22], [-25, 34], [-34, 36]], "#1c2a36", "#8296a8", 1);
    drawPolygon(ctx, [[34, 24], [25, 22], [25, 34], [34, 36]], "#1c2a36", "#8296a8", 1);

    drawPolygon(ctx, [
        [-18, -CAR_FRONT_EXTENT], [-27, -37], [-34, -17], [-44, 8], [-42, 28], [-31, CAR_REAR_EXTENT], [31, CAR_REAR_EXTENT], [42, 28], [44, 8], [34, -17], [27, -37], [18, -CAR_FRONT_EXTENT],
    ], "#087eb0", "#d8f6ff", 2);
    drawPolygon(ctx, [[-31, -15], [-25, -34], [-17, -44], [17, -44], [25, -34], [31, -15], [24, 6], [-24, 6]], "#00aeef", "#76dcff", 1.5);
    drawPolygon(ctx, [[-23, -20], [-17, -38], [0, -42], [17, -38], [23, -20], [16, -9], [-16, -9]], "#10283e", "#a4efff", 1.5);
    drawPolygon(ctx, [[-15, -36], [-11, -46], [11, -46], [15, -36]], "#183750", "#72d8fa", 1);
    drawPolygon(ctx, [[-37, -8], [-45, -14], [-CAR_HALF_WIDTH, -10], [-43, -4]], "#00aeef", "#c2f4ff", 1);
    drawPolygon(ctx, [[37, -8], [45, -14], [CAR_HALF_WIDTH, -10], [43, -4]], "#00aeef", "#c2f4ff", 1);
    drawPolygon(ctx, [[-27, -5], [-34, 5], [-36, 20], [-28, 29], [-24, 10]], "#076a99", "#54c9f3", 1);
    drawPolygon(ctx, [[27, -5], [34, 5], [36, 20], [28, 29], [24, 10]], "#076a99", "#54c9f3", 1);
    drawPolygon(ctx, [[-38, 21], [-34, 16], [34, 16], [38, 21], [35, 29], [-35, 29]], "#12283a", "#5c7285", 1);
    drawPolygon(ctx, [[-43, 20], [-37, 17], [-37, 24], [-43, 26]], "#101923", "#9baebd", 1);
    drawPolygon(ctx, [[43, 20], [37, 17], [37, 24], [43, 26]], "#101923", "#9baebd", 1);
    ctx.fillStyle = "#e9fbff";
    ctx.fillRect(-32, -1, 7, 3);
    ctx.fillRect(25, -1, 7, 3);
    ctx.fillStyle = "#ff596f";
    ctx.shadowColor = "#ff304d";
    ctx.shadowBlur = 12;
    ctx.fillRect(-31, 27, 12, 6);
    ctx.fillRect(19, 27, 12, 6);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#dff8ff";
    ctx.fillRect(-18, 8, 36, 2);
    ctx.fillStyle = "#263b4d";
    ctx.fillRect(-14, 11, 28, 4);
    ctx.fillStyle = "#e7faff";
    ctx.fillRect(-16, 33, 7, 3);
    ctx.fillRect(9, 33, 7, 3);

    if (streakGlow > 0) {
        const flameLength = 12 + streakGlow * 24;
        ctx.globalAlpha = 0.38 + streakGlow * 0.48;
        ctx.shadowColor = "#00aeef";
        ctx.shadowBlur = 12 + streakGlow * 18;
        drawPolygon(ctx, [[-17, 35], [-9, 35], [-13, 35 + flameLength], [-24, 42]], "#00aeef", "#a6f2ff", 1);
        drawPolygon(ctx, [[9, 35], [17, 35], [24, 42], [13, 35 + flameLength]], "#00aeef", "#a6f2ff", 1);
        ctx.shadowBlur = 0;
        ctx.globalAlpha *= 0.9;
        drawPolygon(ctx, [[-15, 36], [-11, 36], [-14, 35 + flameLength * 0.65], [-19, 41]], "#fff3c4");
        drawPolygon(ctx, [[11, 36], [15, 36], [19, 41], [14, 35 + flameLength * 0.65]], "#fff3c4");
    }
    ctx.restore();
    ctx.globalAlpha = 1;
}

function drawSuperbike(ctx: CanvasRenderingContext2D, state: HighwayState, height: number, playerName: string): void {
    const projection = projectCar(state.carPosition, height, "bike");
    const { x, y, size } = projection;
    const streakGlow = Math.min(1, state.streak / 8);
    const helmetPalette = getRacerAvatarPalette(playerName);
    const riderShift = state.steering * -4.5;
    const treadPhase = (state.roadOffset * 0.28) % 9;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(state.steering * -VEHICLE_SPECS.bike.leanRadians);
    ctx.scale(size, size);
    ctx.shadowBlur = 0;

    // Tight asphalt contact shadow directly under the bike (no outer oval shield aura)
    drawPolygon(ctx, [
        [-13, 18], [13, 18], [15, CAR_REAR_EXTENT + 2], [-15, CAR_REAR_EXTENT + 2],
    ], "rgba(3, 8, 16, 0.52)");

    // Compact front nose fairing & aero bubble windscreen (front tip at -CAR_FRONT_EXTENT)
    drawPolygon(ctx, [
        [-6, -CAR_FRONT_EXTENT], [6, -CAR_FRONT_EXTENT], [12, -37], [13, -24], [-13, -24], [-12, -37],
    ], "#087eb0", "#c9f3ff", 1.4);
    drawPolygon(ctx, [
        [-8, -44], [0, -CAR_FRONT_EXTENT + 2], [8, -44], [10, -31], [-10, -31],
    ], "#0a1e32", "#8be4ff", 1.1);

    // Distinct clip-on handlebars, brake/clutch levers & bar-end mirrors aligned to BIKE_HALF_WIDTH (34px)
    // Left & right metallic clip-on bars
    drawPolygon(ctx, [[-11, -27], [-26, -24], [-26, -21], [-11, -23]], "#9cb6cb", "#dff4ff", 0.9);
    drawPolygon(ctx, [[11, -27], [26, -24], [26, -21], [11, -23]], "#9cb6cb", "#dff4ff", 0.9);
    // Rubber grips
    drawPolygon(ctx, [[-18, -26], [-27, -24.5], [-27, -20.5], [-18, -22]], "#0b111a", "#4f667a", 0.9);
    drawPolygon(ctx, [[18, -26], [27, -24.5], [27, -20.5], [18, -22]], "#0b111a", "#4f667a", 0.9);
    // Front lever guards
    ctx.strokeStyle = "#c8dfef";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-19, -27);
    ctx.lineTo(-26, -28);
    ctx.moveTo(19, -27);
    ctx.lineTo(26, -28);
    ctx.stroke();
    // Bar-end mirrors extending cleanly to ±BIKE_HALF_WIDTH (34px)
    drawPolygon(ctx, [[-27, -24], [-BIKE_HALF_WIDTH, -25], [-BIKE_HALF_WIDTH, -19], [-28, -19]], "#0e2236", "#9be9ff", 1.1);
    drawPolygon(ctx, [[27, -24], [BIKE_HALF_WIDTH, -25], [BIKE_HALF_WIDTH, -19], [28, -19]], "#0e2236", "#9be9ff", 1.1);
    ctx.fillStyle = "#8ce8ff";
    ctx.fillRect(-BIKE_HALF_WIDTH + 1.5, -23.5, 4.5, 3);
    ctx.fillRect(BIKE_HALF_WIDTH - 6, -23.5, 4.5, 3);

    // Narrow sculpted fuel tank & mid-fairing sides
    drawPolygon(ctx, [
        [-12, -24], [12, -24], [14, -4], [11, 10], [-11, 10], [-14, -4],
    ], "#0a6f9e", "#76dcff", 1.1);

    // Rear swingarm struts & right-side angled carbon/titanium exhaust muffler
    drawPolygon(ctx, [[-14, 12], [-10, 12], [-11, 31], [-15, 29]], "#1b2b3c", "#6f8ba3", 1);
    drawPolygon(ctx, [[10, 12], [14, 12], [15, 29], [11, 31]], "#1b2b3c", "#6f8ba3", 1);
    drawPolygon(ctx, [[12, 14], [16.5, 16], [17.5, 27], [13.5, 28]], "#182430", "#9db7cc", 1);
    ctx.fillStyle = "#d9f4ff";
    ctx.fillRect(14.5, 26.5, 2.5, 2);

    // Clearly visible wide black treaded rear tire (y = 11 to CAR_REAR_EXTENT = 37)
    drawPolygon(ctx, [
        [-10, 11], [10, 11], [12, 18], [12, 31], [9, CAR_REAR_EXTENT], [-9, CAR_REAR_EXTENT], [-12, 31], [-12, 18],
    ], "#080c12", "#324354", 1.4);
    // Tire crown rubber shading
    drawPolygon(ctx, [
        [-6, 12], [6, 12], [7, 35], [-7, 35],
    ], "#131b26");
    // Animated rolling tread grooves
    ctx.strokeStyle = "#223041";
    ctx.lineWidth = 1.3;
    for (let ty = 14 + treadPhase; ty < CAR_REAR_EXTENT - 2; ty += 6.5) {
        ctx.beginPath();
        ctx.moveTo(-9.5, ty + 1.5);
        ctx.lineTo(0, ty - 1);
        ctx.lineTo(9.5, ty + 1.5);
        ctx.stroke();
    }
    // Glowing cyan rim accents flanking the tire shoulders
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

    // Narrow, razor-tapered tail fairing above the exposed rear tire
    drawPolygon(ctx, [
        [-12, 4], [12, 4], [10, 15], [6, 21], [-6, 21], [-10, 15],
    ], "#0d2034", "#7ee0ff", 1.2);
    drawPolygon(ctx, [
        [-8, 5], [8, 5], [5, 19], [-5, 19],
    ], "#00aeef", "#d8f6ff", 0.9);
    // Twin red LED tail blades
    ctx.save();
    ctx.fillStyle = "#ff4464";
    ctx.shadowColor = "#ff1f46";
    ctx.shadowBlur = 10;
    drawPolygon(ctx, [[-10.5, 13.5], [-3.5, 16.5], [-4.5, 19], [-11, 16]], "#ff4464");
    drawPolygon(ctx, [[10.5, 13.5], [3.5, 16.5], [4.5, 19], [11, 16]], "#ff4464");
    ctx.restore();

    // Rider tucked lower legs / knee sliders & boots hugging the bike
    drawPolygon(ctx, [[-14, 0], [-17, 7], [-14, 15], [-10, 14], [-11, 3]], "#101a28", "#4f6b85", 1);
    drawPolygon(ctx, [[14, 0], [17, 7], [14, 15], [10, 14], [11, 3]], "#101a28", "#4f6b85", 1);
    ctx.fillStyle = "#dff7ff";
    ctx.fillRect(-16.5, 6, 2.5, 4);
    ctx.fillRect(14, 6, 2.5, 4);

    // Rider arms & gloved hands reaching from leaning shoulders onto the clip-on grips
    drawPolygon(ctx, [
        [-14 + riderShift, -17], [-23, -23.5], [-21, -20], [-13 + riderShift, -11],
    ], "#132131", "#5b7d9b", 1);
    drawPolygon(ctx, [
        [14 + riderShift, -17], [23, -23.5], [21, -20], [13 + riderShift, -11],
    ], "#132131", "#5b7d9b", 1);

    // Rider torso & broad armored shoulders in racing jacket (leans dynamically with steer)
    drawPolygon(ctx, [
        [-16 + riderShift, -18], [-11 + riderShift, -23], [11 + riderShift, -23], [16 + riderShift, -18],
        [15 + riderShift, -6], [10 + riderShift * 0.6, 8], [-10 + riderShift * 0.6, 8], [-15 + riderShift, -6],
    ], "#101b2a", "#6689a8", 1.3);
    // Cloud9 sky-blue armored shoulder pads & spine aero speed hump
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
    // Wrap-around dark visor edge & rear helmet aero spoiler
    drawPolygon(ctx, [
        [hx - 6.5, -32], [hx, -35], [hx + 6.5, -32], [hx + 5.5, -27], [hx - 5.5, -27],
    ], "#071321", helmetPalette.highlight, 0.9);
    drawPolygon(ctx, [
        [hx - 5, -18], [hx + 5, -18], [hx + 3.5, -14.5], [hx - 3.5, -14.5],
    ], "#0c1f33", "#c8f2ff", 0.8);

    // Plasma boost thrust behind the rear wheel on active streaks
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
        ctx.fillText("VAULT", WIDTH - margin - 12 * scale, topY + 18 * scale);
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
        ctx.fillText("AT-RISK", pillX + 16 * scale, pillY + 21 * scale);
        ctx.fillStyle = riskColor;
        ctx.shadowColor = riskColor;
        ctx.shadowBlur = state.pendingPoints > 0 ? 8 * scale : 0;
        ctx.font = `400 ${18 * scale}px ${FONT_DISPLAY}`;
        ctx.fillText(String(state.pendingPoints), pillX + 74 * scale, pillY + 23 * scale, pillW * 0.44);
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
    ctx.fillText("VAULT SCORE", WIDTH - 256, topY + 18);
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
    ctx.fillText("AT-RISK STACK", 38, bottomY + 19);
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
    const rpmNorm = Math.max(0.14, Math.min(1, (kmh - 140) / 260));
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

    ctx.save();
    ctx.translate(Math.sin(nowSec * 43) * state.shake, Math.cos(nowSec * 37) * state.shake * 0.4);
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
            `FINISH IN ${Math.ceil(state.timeRemaining)}s — BANK ${state.pendingPoints} NOW!`,
            centerX,
            centerY + 2 * unitScale,
            WIDTH - 32 * unitScale
        );
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#ff9aa9";
        ctx.font = `700 ${compact ? 10 * unitScale : 12}px ${FONT_DATA}`;
        ctx.fillText("UNBANKED STACK IS LOST AT 0.0s", centerX, centerY + 20 * unitScale, WIDTH - 40 * unitScale);
        ctx.restore();
    }
}