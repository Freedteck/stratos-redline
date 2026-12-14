import type { HighwayEntity, HighwayState } from "./highway";
import {
    CAR_FRONT_EXTENT,
    CAR_HALF_WIDTH,
    CAR_REAR_EXTENT,
    HIGHWAY_DEFAULT_HEIGHT,
    HIGHWAY_WIDTH,
    getRoadTop,
    projectCar,
    projectEntity,
    roadWidthAt,
} from "./highwayGeometry";

const WIDTH = HIGHWAY_WIDTH;
const HEIGHT = HIGHWAY_DEFAULT_HEIGHT;
const BLUE = "#00aeef";
const WHITE = "#f4f8fc";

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
    fill: string,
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

    ctx.globalAlpha = 0.1 + streakGlow * 0.16;
    ctx.fillStyle = accent;
    ctx.fillRect(0, roadTop * 0.985, WIDTH, (2 + streakGlow * 2) * unitScale);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#90a6bb";
    ctx.font = `700 ${10 * unitScale}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.fillText("SKYLINE MOTOR ARENA  /  LIVE", WIDTH / 2, roadTop * 0.78);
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

    drawPolygon(ctx, [
        [topLeft - 7, roadTop], [topLeft, roadTop], [bottomLeft, height], [bottomLeft - 15, height],
    ], stageAccent);
    drawPolygon(ctx, [
        [WIDTH - topLeft, roadTop], [WIDTH - topLeft + 7, roadTop], [WIDTH - bottomLeft + 15, height], [WIDTH - bottomLeft, height],
    ], stageAccent);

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
        ctx.font = `900 ${Math.max(9, size)}px monospace`;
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
        ctx.font = "900 18px ui-monospace, monospace";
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

function drawHud(ctx: CanvasRenderingContext2D, state: HighwayState, compact: boolean, unitScale: number): void {
    const margin = compact ? 14 : 26;
    const gap = compact ? 7 : 10;
    const width = (WIDTH - margin * 2 - gap * 4) / 5;
    const scale = compact ? unitScale : 1;
    const y = compact ? 12 * scale : 54;
    const multiplier = getMultiplier(state.streak);
    const stageAccent = getStageAccent(state.stage);
    const multiplierAccent = multiplier >= 8 ? "#ff6f91" : multiplier >= 5 ? "#ffd166" : "#70f3d0";
    const urgentFinish = state.timeRemaining > 0 && state.timeRemaining <= 8 && state.pendingPoints > 0;
    const meters = [
        { label: "STAGE", value: `${state.stage} / 3`, color: stageAccent },
        { label: "TIME", value: `${state.timeRemaining.toFixed(1)}s`, color: urgentFinish ? "#ff536d" : state.timeRemaining <= 10 ? "#ffbd55" : WHITE },
        { label: "BANKED", value: String(state.totalScore), color: WHITE },
        { label: "AT-RISK", value: String(state.pendingPoints), color: urgentFinish ? "#ffd166" : state.pendingPoints > 0 ? "#70f3d0" : "#9fb2c8" },
        { label: "MULT", value: `${multiplier}x`, color: multiplierAccent },
    ];
    ctx.save();
    ctx.globalAlpha = 0.42 + Math.min(1, state.streak / 8) * 0.3;
    ctx.fillStyle = stageAccent;
    ctx.shadowColor = stageAccent;
    ctx.shadowBlur = 7 * scale;
    ctx.fillRect(margin - 6, y - 9 * scale, WIDTH - margin * 2 + 12, Math.max(1, scale));
    ctx.restore();
    meters.forEach((meter, index) => {
        const x = margin + index * (width + gap);
        if (index > 0) {
            ctx.fillStyle = "rgba(157, 193, 221, 0.3)";
            ctx.fillRect(x - gap / 2, y + 3 * scale, 1 * scale, 47 * scale);
        }
        ctx.fillStyle = meter.color;
        ctx.fillRect(x + 10 * scale, y - 7 * scale, Math.min((index === 4 ? 44 : 28) * scale, width * 0.38), 2 * scale);
        ctx.fillStyle = "#9fb2c8";
        ctx.font = `800 ${(compact ? 13 : 14) * scale}px ui-monospace, monospace`;
        ctx.shadowColor = "rgba(2, 8, 15, 0.9)";
        ctx.shadowBlur = 4 * scale;
        ctx.fillText(meter.label, x + 10, y + 23 * scale, width - 18);
        ctx.fillStyle = meter.color;
        const baseValueSize = (compact ? 20 : 23) * scale;
        const valueSize = Math.min(baseValueSize, (width - 18) / (meter.value.length * 0.65));
        ctx.font = `900 ${valueSize}px ui-monospace, monospace`;
        ctx.fillText(meter.value, x + 10, y + 53 * scale, width - 18);
        ctx.shadowBlur = 0;
        if (index === 4) {
            ctx.globalAlpha = 0.3 + Math.min(1, state.streak / 8) * 0.7;
            ctx.fillRect(x + 10 * scale, y + 62 * scale, (width - 24 * scale) * Math.min(1, multiplier / 8), 2 * scale);
            ctx.globalAlpha = 1;
        }
    });
}

export function renderHighway(
    ctx: CanvasRenderingContext2D,
    state: HighwayState,
    nowSec: number,
    compact: boolean,
    height = HEIGHT,
    unitScale = 1,
    effects: HighwayContactEffect[] = []
): void {
    const roadTop = getRoadTop(height);
    ctx.clearRect(0, 0, WIDTH, height);
    drawStadium(ctx, nowSec, height, roadTop, unitScale, state);
    if (state.timeRemaining <= 10 && state.timeRemaining > 0) {
        const pulse = 0.025 + (Math.sin(nowSec * 5) + 1) * 0.018;
        ctx.fillStyle = `rgba(0, 174, 239, ${pulse})`;
        ctx.fillRect(0, 0, WIDTH, height);
    }

    ctx.save();
    ctx.translate(Math.sin(nowSec * 43) * state.shake, Math.cos(nowSec * 37) * state.shake * 0.4);
    drawRoad(ctx, state, nowSec, height, roadTop, unitScale);
    [...state.entities].sort((a, b) => a.depth - b.depth)
        .forEach((entity) => drawEntity(ctx, entity, height));
    drawCar(ctx, state, height);
    drawContactEffects(ctx, effects);
    if (state.bankingFlash > 0) {
        ctx.globalAlpha = Math.min(0.65, state.bankingFlash);
        ctx.fillStyle = "#70f3d0";
        ctx.fillRect(0, roadTop * 1.01, WIDTH, 4 * unitScale);
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    drawHud(ctx, state, compact, unitScale);
    if (state.transitionRemaining > 0) {
        const alpha = Math.min(1, state.transitionRemaining * 2);
        const accent = getStageAccent(state.stage);
        const centerX = WIDTH / 2;
        const centerY = roadTop + (height - roadTop) * 0.12 + (compact ? 46 * unitScale : 48);
        const lineWidth = compact ? WIDTH - 54 * unitScale : 420;
        const lineX = centerX - lineWidth / 2;
        const enterProgress = 1 - state.transitionRemaining / 2.4;
        const sweepX = lineX + (lineWidth + 120 * unitScale) * enterProgress - 60 * unitScale;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = accent;
        ctx.globalAlpha = alpha * 0.52;
        ctx.fillRect(lineX, centerY - 25 * unitScale, lineWidth, Math.max(1, unitScale));
        ctx.fillRect(lineX, centerY + 27 * unitScale, lineWidth, Math.max(1, unitScale));
        ctx.globalAlpha = alpha * 0.22;
        ctx.fillRect(sweepX, centerY - 29 * unitScale, 72 * unitScale, 60 * unitScale);
        ctx.globalAlpha = alpha;
        ctx.shadowColor = accent;
        ctx.shadowBlur = 18 * unitScale;
        ctx.fillStyle = WHITE;
        ctx.font = `900 ${compact ? 18 * unitScale : 27}px ui-monospace, monospace`;
        ctx.textAlign = "center";
        ctx.fillText(state.transitionText, centerX, centerY + 9 * unitScale + (1 - alpha) * 10 * unitScale, WIDTH - 36 * unitScale);
        ctx.textAlign = "left";
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    } else if (state.timeRemaining > 0 && state.timeRemaining <= 8 && state.pendingPoints > 0) {
        const pulse = 0.58 + (Math.sin(nowSec * 14) + 1) * 0.21;
        const centerX = WIDTH / 2;
        const centerY = roadTop + (height - roadTop) * 0.11 + (compact ? 42 * unitScale : 44);
        const lineWidth = compact ? WIDTH - 44 * unitScale : 540;
        const lineX = centerX - lineWidth / 2;
        ctx.save();
        ctx.globalAlpha = pulse * 0.34;
        ctx.fillStyle = "#2b0d18";
        ctx.fillRect(lineX, centerY - 26 * unitScale, lineWidth, 54 * unitScale);
        ctx.globalAlpha = pulse * 0.9;
        ctx.fillStyle = "#ff536d";
        ctx.fillRect(lineX, centerY - 26 * unitScale, lineWidth, Math.max(2, 2 * unitScale));
        ctx.fillStyle = "#ffd166";
        ctx.fillRect(lineX, centerY + 28 * unitScale, lineWidth, Math.max(2, 2 * unitScale));
        ctx.globalAlpha = 1;
        ctx.shadowColor = "#ff536d";
        ctx.shadowBlur = 16 * unitScale;
        ctx.fillStyle = "#fff5d6";
        ctx.font = `900 ${compact ? 16 * unitScale : 22}px ui-monospace, monospace`;
        ctx.textAlign = "center";
        ctx.fillText(
            `FINISH IN ${Math.ceil(state.timeRemaining)}s — CASH OUT ${state.pendingPoints} NOW!`,
            centerX,
            centerY + 2 * unitScale,
            WIDTH - 32 * unitScale
        );
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#ff9aa9";
        ctx.font = `800 ${compact ? 10 * unitScale : 12}px ui-monospace, monospace`;
        ctx.fillText("UNBANKED STACK IS LOST AT 0.0s", centerX, centerY + 20 * unitScale, WIDTH - 40 * unitScale);
        ctx.restore();
    }
}