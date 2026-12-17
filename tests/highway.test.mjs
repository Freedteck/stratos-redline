import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
});

const { GAME_CONFIG } = await import("../src/config.ts");
const { getWorldTravelRate, HighwaySimulation } = await import("../src/highway.ts");
const { getDisplayKmh } = await import("../src/highwayRenderer.ts");
const { CAR_DEPTH, projectCar, projectEntity, VEHICLE_SPECS, worldDepthForScreenDepth } = await import("../src/highwayGeometry.ts");

function addEntity(game, type, lane = 1, depth = worldDepthForScreenDepth(CAR_DEPTH)) {
    game.state.entities.push({ id: 1000 + game.state.entities.length, type, lane, depth, value: 100 });
}

function depthBeforeFrontContact(type, height = 540) {
    const car = projectCar(1, height);
    let low = 0;
    let high = 1;
    for (let iteration = 0; iteration < 40; iteration++) {
        const depth = (low + high) / 2;
        if (projectEntity(type, 1, depth, height).bottom < car.top) low = depth;
        else high = depth;
    }
    return low;
}

function assertSpeedNear(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 1e-6, `expected speed ${actual} to be near ${expected}`);
}

test("ramps speed progressively across 75s without jumps at the 25- and 50-second transitions", () => {
    const expectedAt = (t) =>
        GAME_CONFIG.baseSpeed + (GAME_CONFIG.maxSpeed - GAME_CONFIG.baseSpeed) * Math.pow(t / GAME_CONFIG.roundDurationSec, 1.7);

    const game = new HighwaySimulation(() => 0.99);
    assert.equal(game.state.timeRemaining, 75);
    assert.equal(GAME_CONFIG.roundDurationSec, 75);
    assert.equal(GAME_CONFIG.baseSpeed, 480);
    assert.equal(game.state.speed, 480);

    game.step(12.5);
    assertSpeedNear(game.state.speed, expectedAt(12.5));
    game.step(12.5);
    assert.equal(game.state.timeRemaining, 50);
    assert.equal(game.state.stage, 2);
    const speed25 = game.state.speed;
    assertSpeedNear(speed25, expectedAt(25));
    assert.equal(game.state.transitionText, "STAGE 2: SHIFT & WEAVE");

    game.step(12.5);
    assertSpeedNear(game.state.speed, expectedAt(37.5));
    game.step(12.5);
    assert.equal(game.state.timeRemaining, 25);
    assert.equal(game.state.stage, 3);
    assert.equal(GAME_CONFIG.maxSpeed, 1220);
    const speed50 = game.state.speed;
    assertSpeedNear(speed50, expectedAt(50));
    assert.equal(game.state.transitionText, "STAGE 3: FINAL OVERDRIVE");

    game.step(12.5);
    assertSpeedNear(game.state.speed, expectedAt(62.5));
    game.step(12.5);
    assert.equal(game.state.timeRemaining, 0);
    assert.equal(game.state.stage, 3);
    assertSpeedNear(game.state.speed, GAME_CONFIG.maxSpeed);

    // Confirm progressive acceleration: each 25s stage gains more speed than the previous one
    assert.ok((speed50 - speed25) > (speed25 - GAME_CONFIG.baseSpeed));
    assert.ok((GAME_CONFIG.maxSpeed - speed50) > (speed50 - speed25));
});

test("speed telemetry maps the configured speed range and clamps at both ends", () => {
    assert.equal(getDisplayKmh(GAME_CONFIG.baseSpeed, 0), 180);
    assert.equal(getDisplayKmh((GAME_CONFIG.baseSpeed + GAME_CONFIG.maxSpeed) / 2, 0), 310);
    assert.equal(getDisplayKmh(GAME_CONFIG.maxSpeed, 0), 440);
    assert.equal(getDisplayKmh(0, 0), 180);
    assert.equal(getDisplayKmh(GAME_CONFIG.maxSpeed + 100, 0), 440);
});

test("fastest-stage hazards remain visible for at least 0.85 seconds before front contact", () => {
    const warningSeconds = depthBeforeFrontContact("wipeout") / getWorldTravelRate(GAME_CONFIG.maxSpeed);
    assert.ok(warningSeconds >= 0.85, `expected at least 0.85 seconds of warning, got ${warningSeconds.toFixed(2)}`);
});

test("spawns safe two-lane pickup lines early and raises core value in final stage", () => {
    const game = new HighwaySimulation(() => 0.99);
    game.step(1.7);
    assert.equal(game.state.entities.length, 2);
    assert.ok(game.state.entities.every((entity) => entity.type === "core" && entity.value === 100));
    assert.notEqual(game.state.entities[0].lane, game.state.entities[1].lane);

    game.step(58.3);
    assert.equal(game.state.stage, 3);
    game.step(1.1);
    assert.ok(game.state.entities.some((entity) => entity.type === "core" && entity.value === 225));
});

test("uses visual car overlap for pickup collision and misses a separated lane", () => {
    const hit = new HighwaySimulation();
    addEntity(hit, "core");
    hit.step(0.05);
    assert.equal(hit.state.pendingPoints, 100);
    assert.equal(hit.state.hits, 1);
    assert.equal(hit.state.streak, 1);
    assert.deepEqual(hit.drainEvents().map((event) => event.type), ["pickup"]);

    const miss = new HighwaySimulation();
    miss.setLane(2);
    miss.state.carPosition = 2;
    addEntity(miss, "core", 0);
    miss.step(0.9);
    assert.equal(miss.state.pendingPoints, 0);
    assert.equal(miss.state.hits, 0);
    assert.equal(miss.state.entities.length, 0);
});

test("collects pickups at first front-bumper overlap rather than at the car center depth", () => {
    const game = new HighwaySimulation();
    addEntity(game, "core", 1, depthBeforeFrontContact("core") - getWorldTravelRate(GAME_CONFIG.baseSpeed) * 0.08);
    game.step(0.15);

    assert.equal(game.state.pendingPoints, 100);
    assert.equal(game.state.hits, 1);
    const [event] = game.drainEvents();
    assert.equal(event.type, "pickup");
    assert.ok(event.contact.y < projectCar(1, 540).y);
});

test("all entity types collide on their perspective bounds and only once", () => {
    for (const type of ["core", "drain", "wipeout"]) {
        const game = new HighwaySimulation();
        game.state.pendingPoints = 500;
        addEntity(game, type, 1, depthBeforeFrontContact(type) - getWorldTravelRate(GAME_CONFIG.baseSpeed) * 0.08);
        game.step(0.25);

        const events = game.drainEvents();
        assert.equal(events.length, 1, `${type} should emit one contact event`);
        assert.equal(events[0].type, type === "core" ? "pickup" : type);
        assert.ok(events[0].contact.y < projectCar(1, 540).y);
        if (type === "drain") assert.equal(events[0].lostPoints, 175);
        if (type === "wipeout") assert.equal(events[0].lostPoints, 500);
    }
});

test("uses the smoothly moving car position to resolve lane-transition contacts", () => {
    const game = new HighwaySimulation();
    addEntity(game, "core", 1, depthBeforeFrontContact("core") - getWorldTravelRate(GAME_CONFIG.baseSpeed) * 0.08);
    game.setLane(0);
    game.step(0.15);

    assert.equal(game.state.hits, 1);
    assert.equal(game.state.pendingPoints, 100);
});

test("scales the same front-to-body collision window to tall mobile canvases", () => {
    const game = new HighwaySimulation();
    addEntity(game, "core", 1, depthBeforeFrontContact("core", 1115) - getWorldTravelRate(GAME_CONFIG.baseSpeed) * 0.08);
    game.step(0.45, 1115);

    assert.equal(game.state.hits, 1);
    const [event] = game.drainEvents();
    assert.ok(event.contact.y < projectCar(1, 1115).y);
});

test("drain hazards cut the GT Supercar stack by thirty-five percent and step down the streak", () => {
    const game = new HighwaySimulation();
    game.state.pendingPoints = 101;
    game.state.streak = 4;
    addEntity(game, "drain");
    game.step(0.05);

    assert.equal(game.state.pendingPoints, 66);
    assert.equal(game.state.streak, 2);
    assert.equal(game.state.chokes, 1);
    assert.equal(game.state.shake, 5);
    const [event] = game.drainEvents();
    assert.equal(event.type, "drain");
    assert.equal(event.lostPoints, 35);
});

test("wipeouts clear the risk stack and streak while cash out banks and resets multiplier", () => {
    const game = new HighwaySimulation();
    game.state.pendingPoints = 900;
    game.state.streak = 7;
    addEntity(game, "wipeout");
    game.step(0.05);
    assert.equal(game.state.pendingPoints, 0);
    assert.equal(game.state.streak, 0);
    assert.equal(game.state.chokes, 1);
    assert.equal(game.state.shake, 12);

    game.state.pendingPoints = 450;
    game.state.streak = 6;
    assert.equal(game.cashOut(), 450);
    assert.equal(game.state.totalScore, 450);
    assert.equal(game.state.pendingPoints, 0);
    assert.equal(game.state.streak, 0);
    assert.equal(game.state.cashOuts, 1);
    assert.equal(game.cashOut(), 0);
});

test("clamps lane selection and interpolates the car smoothly", () => {
    const game = new HighwaySimulation();
    game.setLane(-1);
    assert.equal(game.state.lane, 0);
    game.step(0.1);
    assert.ok(game.state.carPosition < 1 && game.state.carPosition > 0);
    game.shiftLane(1);
    game.shiftLane(1);
    assert.equal(game.state.lane, 2);
});

test("generates navigable multi-lane formations in stages 2 and 3", () => {
    for (const [elapsed, roll] of [[30, 0.1], [30, 0.35], [30, 0.6], [60, 0.12], [60, 0.4], [60, 0.8]]) {
        let index = 0;
        const rolls = [roll, 0.1, 0.7];
        const game = new HighwaySimulation(() => rolls[index++ % rolls.length]);
        game.step(elapsed);
        game.state.entities = [];
        game.spawnElapsed = 0;
        game.step(1.1);
        const wave = game.state.entities;
        assert.ok(wave.length >= 2, `expected multi-lane wave at ${elapsed}s with roll ${roll}`);
        const lanes = new Set(wave.map((entity) => entity.lane));
        assert.equal(lanes.size, wave.length, "entities in a wave should occupy distinct lanes");
        const hazardLanes = new Set(wave.filter((entity) => entity.type !== "core").map((entity) => entity.lane));
        assert.ok(hazardLanes.size <= 2, "at least one lane must remain hazard-free");
    }
});

test("awards multiplier-scaled near-miss bonus once when grazing an adjacent hazard", () => {
    const graze = new HighwaySimulation();
    graze.state.streak = 4; // 3x multiplier
    addEntity(graze, "wipeout", 0, worldDepthForScreenDepth(CAR_DEPTH - 0.06));
    graze.step(0.45);
    assert.equal(graze.state.nearMisses, 1);
    assert.equal(graze.state.pendingPoints, 120);
    const events = graze.drainEvents();
    assert.equal(events.length, 1);
    assert.equal(events[0].type, "nearMiss");
    assert.equal(events[0].points, 120);

    const distant = new HighwaySimulation();
    distant.setLane(2);
    distant.state.carPosition = 2;
    addEntity(distant, "wipeout", 0, worldDepthForScreenDepth(CAR_DEPTH - 0.06));
    distant.step(0.45);
    assert.equal(distant.state.nearMisses, 0);
    assert.equal(distant.state.pendingPoints, 0);
});

test("stage 3 enforces relaxed 1.0s spacing and prevents consecutive 0-to-2 safe-lane jumps", () => {
    // Alternating rolls designed to produce 2-hazard waves whose raw safe lane alternates 0 -> 2 -> 0 -> 2
    const waveRolls = [
        0.1, 0.4, 0.1, // primary=1, secondary=2, tertiary(safe)=0
        0.1, 0.0, 0.1, // primary=0, secondary=1, tertiary(safe)=2 (would jump 0 -> 2!)
        0.1, 0.4, 0.1, // tertiary(safe)=0
        0.1, 0.0, 0.1, // tertiary(safe)=2
    ];
    let idx = 0;
    const game = new HighwaySimulation(() => waveRolls[idx++ % waveRolls.length]);
    game.step(60);
    assert.equal(game.state.stage, 3);
    game.state.entities = [];
    game.spawnElapsed = 0;

    // 0.92s should not spawn yet at Stage 3's 1.0s spacing
    game.step(0.92);
    assert.equal(game.state.entities.length, 0);

    let previousSafeLane = null;
    for (let w = 0; w < 6; w++) {
        game.state.entities = [];
        game.step(w === 0 ? 0.1 : 1.0);
        const wave = game.state.entities;
        const hazardLanes = new Set(wave.filter((e) => e.type !== "core").map((e) => e.lane));
        const safeLanes = [0, 1, 2].filter((lane) => !hazardLanes.has(lane));
        assert.equal(safeLanes.length, 1);
        const safeLane = safeLanes[0];
        if (previousSafeLane !== null) {
            assert.ok(
                Math.abs(safeLane - previousSafeLane) <= 1,
                `safe lane jumped too far: ${previousSafeLane} -> ${safeLane}`
            );
        }
        previousSafeLane = safeLane;
    }
});

test("GT Supercar vs. Apex Superbike enforce aligned hitboxes, EMP drain modifiers, steering speed, and near-miss scaling", () => {
    const carBounds = projectCar(1, 540, "car");
    const bikeBounds = projectCar(1, 540, "bike");
    assert.equal((carBounds.right - carBounds.left) / 2, VEHICLE_SPECS.car.halfWidth);
    assert.equal((bikeBounds.right - bikeBounds.left) / 2, VEHICLE_SPECS.bike.halfWidth);
    assert.equal(VEHICLE_SPECS.car.halfWidth, 49);
    assert.equal(VEHICLE_SPECS.bike.halfWidth, 34);

    // Edge-case lateral graze: car (49px half-width) clips an offset lane-0 hazard, while bike (34px) clears it cleanly
    const carEdge = new HighwaySimulation();
    carEdge.state.carPosition = 0.34;
    carEdge.state.lane = 0.34;
    carEdge.state.pendingPoints = 200;
    addEntity(carEdge, "wipeout", 0, worldDepthForScreenDepth(CAR_DEPTH));
    carEdge.step(0.05);
    assert.equal(carEdge.state.chokes, 1, "GT Supercar 49px halfWidth should contact edge hazard");

    const bikeEdge = new HighwaySimulation();
    bikeEdge.setVehicle("bike");
    bikeEdge.state.carPosition = 0.34;
    bikeEdge.state.lane = 0.34;
    bikeEdge.state.pendingPoints = 200;
    addEntity(bikeEdge, "wipeout", 0, worldDepthForScreenDepth(CAR_DEPTH));
    bikeEdge.step(0.05);
    assert.equal(bikeEdge.state.chokes, 0, "Apex Superbike 34px halfWidth should clear the exact same edge hazard");

    // EMP Strip drain modifier: Car -35% vs. Bike -50%
    const carDrain = new HighwaySimulation();
    carDrain.state.pendingPoints = 400;
    addEntity(carDrain, "drain", 1, worldDepthForScreenDepth(CAR_DEPTH));
    carDrain.step(0.05);
    assert.equal(carDrain.state.pendingPoints, 260);

    const bikeDrain = new HighwaySimulation();
    bikeDrain.setVehicle("bike");
    bikeDrain.state.pendingPoints = 400;
    addEntity(bikeDrain, "drain", 1, worldDepthForScreenDepth(CAR_DEPTH));
    bikeDrain.step(0.05);
    assert.equal(bikeDrain.state.pendingPoints, 200);

    // Near-Miss bonus scaling: Car 1.0x (120) vs. Bike 1.25x (150) at 3x streak multiplier
    const bikeGraze = new HighwaySimulation();
    bikeGraze.setVehicle("bike");
    bikeGraze.state.streak = 4; // 3x multiplier
    addEntity(bikeGraze, "wipeout", 0, worldDepthForScreenDepth(CAR_DEPTH - 0.06));
    bikeGraze.step(0.45);
    assert.equal(bikeGraze.state.nearMisses, 1);
    assert.equal(bikeGraze.state.pendingPoints, 150);

    // Snappier steering on Superbike (16.5) vs. Supercar (12.5)
    const carSteer = new HighwaySimulation();
    const bikeSteer = new HighwaySimulation();
    bikeSteer.setVehicle("bike");
    carSteer.setLane(0);
    bikeSteer.setLane(0);
    carSteer.step(0.05);
    bikeSteer.step(0.05);
    assert.ok(bikeSteer.state.carPosition < carSteer.state.carPosition, "Superbike should steer faster toward target lane");
});