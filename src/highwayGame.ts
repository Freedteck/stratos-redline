import type { StratosAudio } from "./audio";
import { computeArchetype, type RunStats } from "./archetype";
import { downloadCollectorCard, renderCollectorCard, shareCollectorCard, type CollectorCardShareNavigator } from "./collectorCard";
import {
    allocateBoothCallsign,
    clearLeaderboard,
    clearLiveHeat,
    getLeaderboard,
    recordScore,
    sanitizeRacerName,
    updateScoreTag,
    writeLiveHeat,
    type LeaderboardEntry,
    type LiveHeatStatus,
} from "./leaderboard";
import { computeAttractSteering, HighwaySimulation, type HighwayEvent, type HighwayState } from "./highway";
import { VEHICLE_SPECS, type VehicleType } from "./highwayGeometry";
import { HIGHWAY_CONTACT_EFFECT_LIFETIME_SEC, renderHighway, type HighwayContactEffect } from "./highwayRenderer";
import { createRacerAvatarDataUrl } from "./racerAvatar";

export type GamePhase = "attract" | "countdown" | "playing" | "gameover";

export interface BoothUI {
    overlay: HTMLElement;
    attractView: HTMLElement;
    countdownView: HTMLElement;
    playingView: HTMLElement;
    gameoverView: HTMLElement;
    countdownLabel: HTMLElement;
    leaderboardPanel: HTMLElement;
    leaderboardList: HTMLOListElement;
    leaderboardStatus: HTMLElement;
    finalScore: HTMLElement;
    unbankedLost: HTMLElement;
    maxStreak: HTMLElement;
    hits: HTMLElement;
    chokes: HTMLElement;
    cashOuts: HTMLElement;
    accuracy: HTMLElement;
    archetypeTitle: HTMLElement;
    archetypeSubtitle: HTMLElement;
    cardPreview: HTMLCanvasElement;
    gameoverTimer: HTMLElement;
    tagEntry: HTMLElement;
    tagInput: HTMLInputElement;
    startNameInput: HTMLInputElement;
    startBtn: HTMLButtonElement;
    vehicleCarBtn?: HTMLButtonElement | null;
    vehicleBikeBtn?: HTMLButtonElement | null;
    empLegendText?: HTMLElement | null;
    resultVehicleBadge?: HTMLElement | null;
    laneLeftBtn: HTMLButtonElement;
    laneRightBtn: HTMLButtonElement;
    saveScoreBtn: HTMLButtonElement;
    playAgainBtn: HTMLButtonElement;
    newRacerBtn?: HTMLButtonElement | null;
    downloadCardBtn: HTMLButtonElement;
    shareCardBtn: HTMLButtonElement;
    shareStatus: HTMLElement;
    resetBoardBtn: HTMLButtonElement;
    mobileBoardBtn?: HTMLButtonElement | null;
    closeBoardBtn?: HTMLButtonElement | null;
}

interface TouchStart {
    id: number;
    x: number;
    y: number;
}

export class StratosRedlineGame {
    private readonly ctx: CanvasRenderingContext2D;
    private readonly simulation = new HighwaySimulation();
    private readonly demoSimulation = new HighwaySimulation();
    private readonly canvas: HTMLCanvasElement;
    private readonly cashOutBtn: HTMLButtonElement;
    private readonly audio: StratosAudio;
    private readonly ui: BoothUI;
    private readonly contactEffects: HighwayContactEffect[] = [];
    private readonly demoContactEffects: HighwayContactEffect[] = [];
    private cachedLeaderboard: LeaderboardEntry[] = [];
    private logicalHeight = 540;
    private lastFrameTime = 0;
    private rafId: number | null = null;
    private countdownElapsed = 0;
    private countdownCue = "3";
    private gameoverInactivity = 25;
    private scoreSaved = false;
    private savedEntryId: string | null = null;
    private resetConfirmUntil = 0;
    private roundSummaryLogged = false;
    private menuAudioUnlocked = false;
    private touchStart: TouchStart | null = null;
    private currentPlayerName = "";
    private runFallbackName = "";
    private selectedVehicle: VehicleType = "car";
    private lastWarningSecond = 0;
    private mobileBoardOpen = false;
    private liveHeatElapsed = 0;
    private cashOutRevealShown = false;
    public phase: GamePhase = "attract";

    constructor(canvas: HTMLCanvasElement, cashOutBtn: HTMLButtonElement, audio: StratosAudio, ui: BoothUI) {
        this.canvas = canvas;
        this.cashOutBtn = cashOutBtn;
        this.audio = audio;
        this.ui = ui;
        const context = canvas.getContext("2d");
        if (!context) {
            throw new Error("Could not initialize 2D canvas context.");
        }
        this.ctx = context;
        this.cashOutBtn.addEventListener("animationend", (event: AnimationEvent) => {
            if (event.animationName === "cashout-first-risk" && this.cashOutBtn.dataset) {
                delete this.cashOutBtn.dataset.firstRisk;
            }
        });
        this.currentPlayerName = sanitizeRacerName(ui.startNameInput.value) || allocateBoothCallsign();
        this.runFallbackName = this.currentPlayerName;
        ui.startNameInput.value = this.currentPlayerName;
        this.resizeCanvas();
        this.bindEvents();
        this.syncVehicleUi();
        this.syncUi();
        this.refreshLeaderboard();
    }

    public get state(): HighwayState {
        return this.simulation.state;
    }

    public get roundStats(): Pick<HighwayState, "maxStreak" | "hits" | "nearMisses" | "chokes" | "cashOuts"> {
        return this.state;
    }

    public setVehicle(vehicle: VehicleType): void {
        this.selectedVehicle = vehicle;
        this.simulation.setVehicle(vehicle);
        this.demoSimulation.setVehicle(vehicle);
        this.syncVehicleUi();
        if (this.phase === "gameover") {
            this.renderCardPreview();
        }
    }

    public getVehicle(): VehicleType {
        return this.selectedVehicle;
    }

    private syncVehicleUi(): void {
        const isCar = this.selectedVehicle === "car";
        if (this.ui.vehicleCarBtn) {
            this.ui.vehicleCarBtn.classList?.toggle?.("is-active", isCar);
            this.ui.vehicleCarBtn.setAttribute?.("aria-checked", isCar ? "true" : "false");
        }
        if (this.ui.vehicleBikeBtn) {
            this.ui.vehicleBikeBtn.classList?.toggle?.("is-active", !isCar);
            this.ui.vehicleBikeBtn.setAttribute?.("aria-checked", !isCar ? "true" : "false");
        }
        if (this.ui.empLegendText) {
            this.ui.empLegendText.textContent = isCar ? "EMP STRIP -35%" : "EMP STRIP -50%";
        }
        if (this.ui.resultVehicleBadge) {
            this.ui.resultVehicleBadge.textContent = VEHICLE_SPECS[this.selectedVehicle].label;
        }
    }

    public start(): void {
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
        }
        this.lastFrameTime = performance.now();
        const tick = (now: number) => {
            const dt = Math.min(0.1, Math.max(0, (now - this.lastFrameTime) / 1000));
            this.lastFrameTime = now;
            this.update(dt, now / 1000);
            this.render(now / 1000);
            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    }

    public update(dt: number, nowSec: number): void {
        const elapsed = Math.max(0, dt);
        this.updateContactEffects(elapsed);
        if (this.resetConfirmUntil > 0 && nowSec > this.resetConfirmUntil) {
            this.clearResetConfirmation();
        }

        if (this.phase === "playing") {
            this.simulation.step(elapsed, this.logicalHeight);
            this.audio.updateMusic(this.state.stage);
            this.audio.updateEngine?.(this.state.speed, this.state.streak, this.state.steering, this.selectedVehicle);
            const forceHeatSync = this.processEvents();
            this.syncCashOutUrgency();
            this.liveHeatElapsed += elapsed;
            if (forceHeatSync || this.liveHeatElapsed >= 0.25) {
                this.publishLiveHeat();
            }
            if (this.state.timeRemaining > 0 && this.state.timeRemaining <= 5 && this.state.pendingPoints > 0) {
                const wholeSecond = Math.ceil(this.state.timeRemaining);
                if (wholeSecond !== this.lastWarningSecond) {
                    this.lastWarningSecond = wholeSecond;
                    this.audio.playFinishWarning?.();
                }
            }
            if (this.state.timeRemaining <= 0) {
                this.finishRound();
            }
        } else {
            this.audio.updateMenuMusic();
            if (this.phase === "attract") {
                this.updateAttractDemo(elapsed);
            } else if (this.phase === "countdown") {
                this.updateCountdown(elapsed);
            } else if (this.phase === "gameover") {
                this.gameoverInactivity = Math.max(0, this.gameoverInactivity - elapsed);
                this.ui.gameoverTimer.textContent = String(Math.ceil(this.gameoverInactivity));
                if (this.gameoverInactivity <= 0) {
                    this.reset();
                }
            }
        }
    }

    private updateAttractDemo(dt: number): void {
        const step = Math.min(dt, 0.1);
        const decision = computeAttractSteering(this.demoSimulation.state);
        if (decision.targetLane !== this.demoSimulation.state.lane) {
            this.demoSimulation.setLane(decision.targetLane);
        }
        if (decision.shouldCashOut) {
            this.demoSimulation.cashOut();
        }
        this.demoSimulation.step(step, this.logicalHeight);
        this.demoSimulation.drainEvents().forEach((event) => {
            if (event.type !== "cashOut") {
                this.demoContactEffects.push({
                    type: event.type,
                    x: event.contact.x,
                    y: event.contact.y,
                    points: event.type === "pickup" || event.type === "nearMiss" ? event.points : 0,
                    lostPoints: event.type === "pickup" || event.type === "nearMiss" ? 0 : event.lostPoints,
                    age: 0,
                });
            }
        });
        if (this.demoSimulation.state.timeRemaining <= 0) {
            this.demoSimulation.reset();
            this.demoContactEffects.length = 0;
        }
    }

    private getTargetChaser(): { rank: number; tag: string; score: number } | null {
        const entries = this.cachedLeaderboard;
        for (let i = entries.length - 1; i >= 0; i--) {
            if (entries[i].score > this.state.totalScore) {
                return { rank: i + 1, tag: entries[i].tag, score: entries[i].score };
            }
        }
        return null;
    }

    private getMultiplier(streak: number): number {
        if (streak >= 8) return 8;
        if (streak >= 6) return 5;
        if (streak >= 4) return 3;
        if (streak >= 2) return 2;
        return 1;
    }

    private publishLiveHeat(): void {
        if (this.phase !== "countdown" && this.phase !== "playing") {
            clearLiveHeat();
            return;
        }
        this.liveHeatElapsed = 0;
        const multiplier = this.getMultiplier(this.state.streak);
        let status: LiveHeatStatus = "safe";
        let eventPoints = 0;
        if (this.phase === "countdown") {
            status = "countdown";
        } else if ((this.state.wipeoutFlash ?? 0) > 0) {
            status = "wiped";
            eventPoints = this.state.lastWipedPoints ?? 0;
        } else if (this.state.bankingFlash > 0 && (this.state.lastBankedPoints ?? 0) > 0) {
            status = "banked";
            eventPoints = this.state.lastBankedPoints ?? 0;
        } else if (
            this.state.pendingPoints > 0 &&
            (multiplier >= 8 || (this.state.timeRemaining > 0 && this.state.timeRemaining <= 8))
        ) {
            status = "bank-or-bust";
        } else if (this.state.pendingPoints > 0) {
            status = "at-risk";
        }
        writeLiveHeat({
            tag: this.currentPlayerName || this.runFallbackName || "RACER",
            vehicle: this.selectedVehicle,
            phase: this.phase,
            stage: this.state.stage,
            totalScore: this.state.totalScore,
            pendingPoints: this.state.pendingPoints,
            multiplier,
            timeRemaining: this.state.timeRemaining,
            status,
            eventPoints,
            updatedAt: Date.now(),
        });
    }

    public render(nowSec: number): void {
        if (this.phase === "attract") {
            renderHighway(
                this.ctx,
                this.demoSimulation.state,
                nowSec,
                this.isCompactViewport(),
                this.logicalHeight,
                this.getUnitScale(),
                this.demoContactEffects,
                { demoMode: true, playerName: this.currentPlayerName || this.runFallbackName || "RACER" }
            );
            return;
        }
        renderHighway(
            this.ctx,
            this.state,
            nowSec,
            this.isCompactViewport(),
            this.logicalHeight,
            this.getUnitScale(),
            this.contactEffects,
            { targetChaser: this.getTargetChaser(), playerName: this.currentPlayerName || this.runFallbackName || "RACER" }
        );
    }

    public reset(): void {
        this.activateMenuAudio();
        clearLiveHeat();
        this.currentPlayerName = allocateBoothCallsign();
        this.runFallbackName = this.currentPlayerName;
        this.ui.startNameInput.value = this.currentPlayerName;
        this.clearRunSession();
        this.phase = "attract";
        this.gameoverInactivity = 25;
        this.syncUi();
        this.refreshLeaderboard();
    }

    public newRacer(): void {
        this.reset();
    }

    public startRun(): void {
        if (this.phase === "attract") {
            this.beginCountdown();
        }
    }

    public playAgain(): void {
        if (this.phase === "attract" || this.phase === "gameover") {
            this.beginCountdown();
        }
    }

    public restart(): void {
        if (this.phase === "playing") {
            this.beginCountdown();
        } else if (this.phase !== "countdown") {
            this.reset();
        }
    }

    public moveLane(direction: -1 | 1): void {
        if (this.phase === "playing") {
            const prevLane = this.state.lane;
            this.simulation.shiftLane(direction);
            if (this.state.lane !== prevLane) {
                this.audio.playSteer?.();
            }
            this.syncLaneButtons();
        }
    }

    public setLane(lane: number): void {
        if (this.phase === "playing") {
            const prevLane = this.state.lane;
            this.simulation.setLane(lane);
            if (this.state.lane !== prevLane) {
                this.audio.playSteer?.();
            }
            this.syncLaneButtons();
        }
    }

    public cashOut(): void {
        if (this.phase !== "playing" || this.state.timeRemaining <= 0) {
            return;
        }
        const banked = this.simulation.cashOut();
        this.processEvents();
        if (banked > 0) {
            this.publishLiveHeat();
        }
        this.syncUi();
    }

    private syncLaneButtons(): void {
        const isPlaying = this.phase === "playing";
        this.ui.laneLeftBtn.disabled = !isPlaying || this.state.lane <= 0;
        this.ui.laneRightBtn.disabled = !isPlaying || this.state.lane >= 2;
    }

    private syncCashOutUrgency(): void {
        const isPlaying = this.phase === "playing";
        const hasPending = isPlaying && this.state.pendingPoints > 0;
        const isUrgent = hasPending && this.state.timeRemaining > 0 && this.state.timeRemaining <= 8;
        if (hasPending && !this.cashOutRevealShown) {
            this.cashOutRevealShown = true;
            this.cashOutBtn.dataset.firstRisk = "true";
        }
        this.cashOutBtn.disabled = !hasPending;
        if (this.cashOutBtn.dataset) {
            this.cashOutBtn.dataset.urgent = isUrgent ? "true" : "false";
        }
    }

    private resizeCanvas(): void {
        const pixelRatio = window.devicePixelRatio || 1;
        const rect = this.canvas.getBoundingClientRect();
        const nextLogicalHeight = this.isCompactViewport() && rect.width > 0 && rect.height > 0
            ? Math.round(rect.height * 960 / rect.width)
            : 540;
        const nextWidth = Math.round(960 * pixelRatio);
        const nextHeight = Math.round(nextLogicalHeight * pixelRatio);
        this.logicalHeight = nextLogicalHeight;
        if (this.canvas.width !== nextWidth || this.canvas.height !== nextHeight) {
            this.canvas.width = nextWidth;
            this.canvas.height = nextHeight;
        }
        this.ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    }

    private isCompactViewport(): boolean {
        return window.innerWidth <= 768 || window.innerHeight > window.innerWidth;
    }

    private getUnitScale(): number {
        const width = this.canvas.getBoundingClientRect().width;
        return this.isCompactViewport() && width > 0 ? Math.max(1, 960 / width) : 1;
    }

    private getLogicalPointerPosition(event: PointerEvent): { x: number; y: number } | null {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
            return null;
        }
        return {
            x: (event.clientX - rect.left) * 960 / rect.width,
            y: (event.clientY - rect.top) * this.logicalHeight / rect.height,
        };
    }

    private isInsideCanvas(point: { x: number; y: number } | null): point is { x: number; y: number } {
        return point !== null && point.x >= 0 && point.x <= 960 && point.y >= 0 && point.y <= this.logicalHeight;
    }

    private beginCountdown(): void {
        this.activateMenuAudio();
        if (this.phase === "attract") {
            this.currentPlayerName = sanitizeRacerName(this.ui.startNameInput.value) || allocateBoothCallsign();
        } else if (this.phase === "gameover") {
            this.currentPlayerName = sanitizeRacerName(this.ui.tagInput.value) || this.currentPlayerName || allocateBoothCallsign();
        } else if (!this.currentPlayerName) {
            this.currentPlayerName = sanitizeRacerName(this.ui.tagInput.value) || allocateBoothCallsign();
        }
        this.runFallbackName = this.currentPlayerName;
        this.ui.startNameInput.value = this.currentPlayerName;
        this.clearRunSession();
        this.phase = "countdown";
        this.ui.countdownLabel.textContent = this.countdownCue;
        if (this.ui.countdownView.dataset) {
            this.ui.countdownView.dataset.lights = "1";
        }
        this.audio.playCountdown();
        this.publishLiveHeat();
        this.syncUi();
    }

    private clearRunSession(): void {
        this.simulation.reset();
        this.cashOutRevealShown = false;
        delete this.cashOutBtn.dataset.firstRisk;
        this.contactEffects.length = 0;
        this.countdownElapsed = 0;
        this.countdownCue = "3";
        this.gameoverInactivity = 25;
        this.scoreSaved = false;
        this.savedEntryId = null;
        this.roundSummaryLogged = false;
        this.lastWarningSecond = 0;
        this.mobileBoardOpen = false;
        this.touchStart = null;
        this.lastFrameTime = performance.now();
        this.ui.tagInput.value = this.currentPlayerName;
        this.ui.leaderboardStatus.textContent = "";
        this.ui.shareStatus.textContent = "";
        this.ui.saveScoreBtn.disabled = false;
        this.ui.saveScoreBtn.hidden = true;
        this.ui.saveScoreBtn.textContent = "RETRY SAVE";
        this.liveHeatElapsed = 0;
        this.clearResetConfirmation();
    }

    private updateCountdown(dt: number): void {
        this.countdownElapsed += dt;
        const cue = this.countdownElapsed < 0.75
            ? "3"
            : this.countdownElapsed < 1.5
                ? "2"
                : this.countdownElapsed < 2.25
                    ? "1"
                    : "GO!";
        if (cue !== this.countdownCue) {
            this.countdownCue = cue;
            this.ui.countdownLabel.textContent = cue;
            if (this.ui.countdownView.dataset) {
                this.ui.countdownView.dataset.lights = cue === "3" ? "1" : cue === "2" ? "3" : cue === "1" ? "5" : "go";
            }
            this.audio.playCountdown(cue === "GO!");
        }
        if (this.countdownElapsed >= 3) {
            const gameplayElapsed = this.countdownElapsed - 3;
            this.phase = "playing";
            this.audio.startMusic(this.state.stage);
            this.syncUi();
            this.simulation.step(gameplayElapsed, this.logicalHeight);
            this.audio.updateMusic(this.state.stage);
            this.audio.updateEngine?.(this.state.speed, this.state.streak, this.state.steering, this.selectedVehicle);
            this.processEvents();
            this.syncCashOutUrgency();
            this.publishLiveHeat();
            if (this.state.timeRemaining <= 0) {
                this.finishRound();
            }
        }
    }

    private processEvents(): boolean {
        let urgentSync = false;
        this.simulation.drainEvents().forEach((event) => {
            this.playEvent(event);
            if (event.type === "wipeout" || event.type === "cashOut") {
                urgentSync = true;
            }
            if (event.type !== "cashOut") {
                this.contactEffects.push({
                    type: event.type,
                    x: event.contact.x,
                    y: event.contact.y,
                    points: event.type === "pickup" || event.type === "nearMiss" ? event.points : 0,
                    lostPoints: event.type === "pickup" || event.type === "nearMiss" ? 0 : event.lostPoints,
                    age: 0,
                });
            }
        });
        return urgentSync;
    }

    private updateContactEffects(dt: number): void {
        for (const list of [this.contactEffects, this.demoContactEffects]) {
            list.forEach((effect) => { effect.age += dt; });
            for (let index = list.length - 1; index >= 0; index--) {
                if (list[index].age >= HIGHWAY_CONTACT_EFFECT_LIFETIME_SEC) {
                    list.splice(index, 1);
                }
            }
        }
    }

    private triggerHaptic(pattern: number | number[]): void {
        try {
            if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
                navigator.vibrate(pattern);
            }
        } catch {
            // Ignore environments where vibration is blocked or unsupported.
        }
    }

    private setMobileBoardOpen(open: boolean): void {
        const allowSheet = this.phase === "attract" || this.phase === "gameover";
        this.mobileBoardOpen = allowSheet && open;
        if (this.ui.overlay.dataset) {
            this.ui.overlay.dataset.mobileBoard = this.mobileBoardOpen ? "open" : "closed";
        }
        if (this.ui.mobileBoardBtn) {
            this.ui.mobileBoardBtn.setAttribute("aria-expanded", String(this.mobileBoardOpen));
        }
        if (this.mobileBoardOpen && this.phase === "gameover") {
            this.noteGameoverActivity();
        }
    }

    private playEvent(event: HighwayEvent): void {
        if (event.type === "pickup") {
            this.audio.accentMusic("hit");
            this.audio.playHit(this.state.streak);
            this.triggerHaptic(12);
        } else if (event.type === "nearMiss") {
            this.audio.accentMusic("nearMiss");
            this.audio.playNearMiss?.();
            this.triggerHaptic([10, 18, 12]);
        } else if (event.type === "drain") {
            this.audio.accentMusic("drain");
            this.audio.playDrain();
            this.triggerHaptic([32, 24, 32]);
        } else if (event.type === "wipeout") {
            this.audio.accentMusic("wipeout");
            this.audio.playChoke();
            this.triggerHaptic(80);
        } else {
            this.audio.accentMusic("cashOut");
            this.audio.playCashOut();
            this.triggerHaptic([16, 22, 26]);
        }
    }

    private finishRound(): void {
        if (this.roundSummaryLogged) {
            return;
        }
        this.roundSummaryLogged = true;
        clearLiveHeat();
        this.activateMenuAudio();
        console.info({
            finalScore: this.state.totalScore,
            unbankedLost: this.state.pendingPoints,
            maxStreak: this.state.maxStreak,
            hits: this.state.hits,
            chokes: this.state.chokes,
            cashOuts: this.state.cashOuts,
        });

        this.phase = "gameover";
        this.gameoverInactivity = 25;
        this.scoreSaved = false;
        this.ui.finalScore.textContent = String(this.state.totalScore);
        this.ui.unbankedLost.textContent = String(this.state.pendingPoints);
        this.ui.maxStreak.textContent = String(this.state.maxStreak);
        this.ui.hits.textContent = String(this.state.hits);
        this.ui.chokes.textContent = String(this.state.chokes);
        this.ui.cashOuts.textContent = String(this.state.cashOuts);
        this.ui.accuracy.textContent = `${Math.round(
            this.state.hits / Math.max(1, this.state.hits + this.state.chokes) * 100
        )}%`;
        this.ui.gameoverTimer.textContent = "25";
        const archetype = computeArchetype(this.getRunStats());
        this.ui.archetypeTitle.textContent = archetype.title;
        this.ui.archetypeSubtitle.textContent = archetype.subtitle;
        this.ui.tagInput.value = this.currentPlayerName;
        this.savedEntryId = null;
        this.ui.saveScoreBtn.disabled = false;
        this.ui.saveScoreBtn.hidden = true;
        this.ui.saveScoreBtn.textContent = "RETRY SAVE";
        this.ui.leaderboardStatus.textContent = "";
        this.ui.shareStatus.textContent = "";
        this.clearResetConfirmation();
        this.refreshLeaderboard();
        this.renderCardPreview();
        this.syncVehicleUi();
        this.syncUi();
        this.saveScore(true);
    }

    private syncUi(): void {
        const isAttract = this.phase === "attract";
        const isCountdown = this.phase === "countdown";
        const isPlaying = this.phase === "playing";
        const isGameover = this.phase === "gameover";
        this.ui.overlay.hidden = isPlaying;
        this.ui.overlay.dataset.phase = this.phase;
        this.ui.attractView.hidden = !isAttract;
        this.ui.countdownView.hidden = !isCountdown;
        this.ui.playingView.hidden = !isPlaying;
        this.ui.gameoverView.hidden = !isGameover;
        this.ui.leaderboardPanel.hidden = !isAttract && !isGameover;
        this.ui.tagEntry.hidden = !isGameover;
        if (!isAttract && !isGameover) {
            this.mobileBoardOpen = false;
        }
        if (this.ui.overlay.dataset) {
            this.ui.overlay.dataset.mobileBoard = this.mobileBoardOpen ? "open" : "closed";
        }
        if (this.ui.mobileBoardBtn) {
            this.ui.mobileBoardBtn.hidden = !isAttract && !isGameover;
            this.ui.mobileBoardBtn.setAttribute("aria-expanded", String(this.mobileBoardOpen));
        }
        this.resizeCanvas();
        this.syncCashOutUrgency();
        this.syncLaneButtons();
        this.ui.downloadCardBtn.disabled = !isGameover;
        this.ui.shareCardBtn.disabled = !isGameover;
        if (this.ui.newRacerBtn) {
            this.ui.newRacerBtn.disabled = !isGameover;
        }
    }

    private refreshLeaderboard(animateRows = true): void {
        const entries = getLeaderboard();
        this.cachedLeaderboard = entries;
        const list = this.ui.leaderboardList;
        list.replaceChildren();
        if (entries.length === 0) {
            const emptyRow = list.ownerDocument.createElement("li");
            emptyRow.className = "empty-board";
            const title = list.ownerDocument.createElement("strong");
            title.className = "empty-board-title";
            title.textContent = "GRID OPEN";
            const message = list.ownerDocument.createElement("span");
            message.className = "empty-board-copy";
            message.textContent = "NO RUNS RECORDED YET";
            const callToAction = list.ownerDocument.createElement("span");
            callToAction.className = "empty-board-cta";
            callToAction.textContent = "SET THE FIRST PACE";
            emptyRow.append(title, message, callToAction);
            list.append(emptyRow);
            return;
        }
        entries.forEach((entry, index) => {
            const row = list.ownerDocument.createElement("li");
            const classes: string[] = [];
            if (entry.id === this.savedEntryId) classes.push("is-player-entry");
            if (!animateRows) classes.push("is-static-row");
            row.className = classes.join(" ");
            row.style.animationDelay = `${index * 55}ms`;
            row.dataset.entryId = entry.id;
            const rank = list.ownerDocument.createElement("span");
            rank.className = "rank-badge";
            rank.textContent = `#${index + 1}`;
            const tag = list.ownerDocument.createElement("span");
            tag.className = "board-tag";
            const avatar = list.ownerDocument.createElement("img");
            avatar.className = "racer-avatar";
            avatar.alt = "";
            avatar.src = createRacerAvatarDataUrl(entry.tag);
            const name = list.ownerDocument.createElement("span");
            name.className = "board-tag-name";
            name.textContent = entry.tag;
            tag.append(avatar, name);
            const streak = list.ownerDocument.createElement("span");
            streak.className = "board-streak";
            streak.textContent = `${entry.maxStreak}x`;
            const score = list.ownerDocument.createElement("span");
            score.className = "board-score";
            score.textContent = String(entry.score);
            row.append(rank, tag, streak, score);
            list.append(row);
        });
    }

    private saveScore(animateRows = false): void {
        this.noteGameoverActivity();
        if (this.phase !== "gameover") return;
        const playerName = sanitizeRacerName(this.ui.tagInput.value) || this.currentPlayerName || this.runFallbackName;
        if (!playerName) return;
        try {
            const wasSaved = this.scoreSaved;
            this.currentPlayerName = playerName;
            this.ui.tagInput.value = playerName;
            const entry = this.scoreSaved && this.savedEntryId
                ? updateScoreTag(this.savedEntryId, playerName)
                : recordScore(this.state.totalScore, this.state.maxStreak, playerName);
            if (!entry) {
                this.ui.leaderboardStatus.textContent = "RUN NO LONGER ON THE LOCAL BOARD";
                return;
            }
            const boardEntries = getLeaderboard();
            const isVisible = boardEntries.some((boardEntry) => boardEntry.id === entry.id);
            this.scoreSaved = true;
            this.savedEntryId = entry.id;
            this.ui.saveScoreBtn.disabled = true;
            this.ui.saveScoreBtn.hidden = true;
            this.refreshLeaderboard(animateRows);
            this.ui.leaderboardStatus.textContent = isVisible
                ? (wasSaved ? "RACER ID UPDATED · BOARD LIVE" : "RUN SAVED · BOARD LIVE")
                : (wasSaved ? "RACER ID UPDATED · LIVE MONITOR SYNCED" : "LOGGED TO TODAY'S LIVE FEED");
            this.renderCardPreview();
        } catch {
            this.ui.saveScoreBtn.disabled = false;
            this.ui.saveScoreBtn.hidden = false;
            this.ui.saveScoreBtn.textContent = "RETRY SAVE";
            this.ui.leaderboardStatus.textContent = "COULD NOT SAVE. CHECK LOCAL STORAGE";
        }
    }

    private resetBoard(): void {
        this.noteGameoverActivity();
        if (this.phase !== "attract" && this.phase !== "gameover") return;
        const nowSec = performance.now() / 1000;
        if (this.resetConfirmUntil > 0 && nowSec <= this.resetConfirmUntil) {
            try {
                clearLeaderboard();
                this.savedEntryId = null;
                this.scoreSaved = false;
                if (this.phase === "attract") {
                    this.currentPlayerName = allocateBoothCallsign();
                    this.runFallbackName = this.currentPlayerName;
                    this.ui.startNameInput.value = this.currentPlayerName;
                }
                this.refreshLeaderboard();
                this.ui.leaderboardStatus.textContent = "LOCAL BOARD CLEARED · READY FOR RACER-01";
            } catch {
                this.ui.leaderboardStatus.textContent = "COULD NOT CLEAR. CHECK LOCAL STORAGE";
            }
            this.clearResetConfirmation();
            return;
        }
        this.resetConfirmUntil = nowSec + 2;
        this.ui.resetBoardBtn.textContent = "Confirm Reset?";
        this.ui.leaderboardStatus.textContent = "Click again within 2 seconds to clear the board";
    }

    private clearResetConfirmation(): void {
        this.resetConfirmUntil = 0;
        this.ui.resetBoardBtn.textContent = "Reset Board";
    }

    private noteGameoverActivity(): void {
        if (this.phase === "gameover") {
            this.gameoverInactivity = 25;
            this.ui.gameoverTimer.textContent = "25";
        }
    }

    private activateMenuAudio(): void {
        this.menuAudioUnlocked = true;
        this.audio.startMenuMusic();
    }

    private getRunStats(): RunStats {
        return {
            totalScore: this.state.totalScore,
            unbankedLost: this.state.pendingPoints,
            maxStreak: this.state.maxStreak,
            hits: this.state.hits,
            chokes: this.state.chokes,
            cashOuts: this.state.cashOuts,
        };
    }

    private getActiveCardName(): string {
        return sanitizeRacerName(this.ui.tagInput.value) || this.currentPlayerName || this.runFallbackName;
    }

    private renderCardPreview(): void {
        const ctx = this.ui.cardPreview.getContext("2d");
        if (ctx) renderCollectorCard(ctx, this.getRunStats(), this.getActiveCardName(), this.selectedVehicle);
    }

    private downloadCard(): void {
        this.noteGameoverActivity();
        if (this.phase === "gameover") {
            downloadCollectorCard(this.getRunStats(), this.getActiveCardName(), this.canvas.ownerDocument, this.selectedVehicle);
        }
    }

    private async shareCard(): Promise<void> {
        this.noteGameoverActivity();
        if (this.phase !== "gameover") return;
        this.ui.shareStatus.textContent = "PREPARING COLLECTOR CARD…";
        try {
            const documentRef = this.canvas.ownerDocument;
            const navigatorRef = (documentRef.defaultView?.navigator as CollectorCardShareNavigator | undefined) ?? navigator;
            const result = await shareCollectorCard(this.getRunStats(), this.getActiveCardName(), documentRef, navigatorRef, this.selectedVehicle);
            if (this.phase !== "gameover") return;
            this.ui.shareStatus.textContent = result.status === "shared"
                ? "COLLECTOR CARD SHARED"
                : result.status === "cancelled"
                    ? "SHARE CANCELLED"
                    : result.copied
                        ? "PNG DOWNLOADED · CAPTION COPIED"
                        : "PNG DOWNLOADED · COPY CAPTION MANUALLY";
        } catch {
            this.ui.shareStatus.textContent = "COULD NOT SHARE COLLECTOR CARD";
        }
    }

    private setPointerLane(x: number): void {
        this.setLane(Math.min(2, Math.floor(x / 320)));
    }

    private bindEvents(): void {
        window.addEventListener("resize", () => this.resizeCanvas());
        const unlockOnGesture = () => {
            if (!this.menuAudioUnlocked || this.audio.isSuspended?.()) {
                if (this.phase === "playing") {
                    this.audio.unlock?.();
                } else {
                    this.activateMenuAudio();
                }
            }
        };
        window.addEventListener("pointerdown", unlockOnGesture, { capture: true });
        window.addEventListener("keydown", (event: KeyboardEvent) => {
            unlockOnGesture();
            if (event.key === "Escape" && this.mobileBoardOpen) {
                this.setMobileBoardOpen(false);
                return;
            }
            const target = event.target as HTMLElement | null;
            if (target?.closest?.("input, button, textarea, select, [contenteditable='true']")) return;
            const key = event.key.toLowerCase();
            if (event.code === "Space") {
                if (this.phase === "attract") {
                    event.preventDefault();
                    this.startRun();
                } else if (this.phase === "playing") {
                    event.preventDefault();
                    this.cashOut();
                } else if (this.phase === "gameover") {
                    event.preventDefault();
                    this.playAgain();
                }
            } else if (key === "arrowleft" || key === "a") {
                event.preventDefault();
                this.moveLane(-1);
            } else if (key === "arrowright" || key === "d") {
                event.preventDefault();
                this.moveLane(1);
            } else if (event.key === "Shift" || key === "e") {
                event.preventDefault();
                this.cashOut();
            }
        });

        this.canvas.addEventListener("pointerdown", (event: PointerEvent) => {
            if (!event.isPrimary) return;
            const point = this.getLogicalPointerPosition(event);
            if (!this.isInsideCanvas(point)) return;
            if (event.pointerType === "touch") {
                this.touchStart = { id: event.pointerId, x: point.x, y: point.y };
            } else if (event.button === 2) {
                this.cashOut();
            } else if (event.button === 0) {
                if (this.phase === "attract") this.startRun();
                else this.setPointerLane(point.x);
            }
        });
        this.canvas.addEventListener("pointerup", (event: PointerEvent) => {
            if (!this.touchStart || this.touchStart.id !== event.pointerId) return;
            const start = this.touchStart;
            this.touchStart = null;
            const point = this.getLogicalPointerPosition(event);
            if (!this.isInsideCanvas(point)) return;
            const dx = point.x - start.x;
            const dy = point.y - start.y;
            if (Math.hypot(dx, dy) <= 16) {
                this.setPointerLane(point.x);
            } else if (Math.abs(dx) > Math.abs(dy)) {
                const lanes = Math.abs(dx) > 320 ? 2 : 1;
                this.setLane(this.state.lane + Math.sign(dx) * lanes);
            }
        });
        this.canvas.addEventListener("pointercancel", (event: PointerEvent) => {
            if (this.touchStart?.id === event.pointerId) this.touchStart = null;
        });
        this.canvas.addEventListener("contextmenu", (event: MouseEvent) => event.preventDefault());

        this.cashOutBtn.addEventListener("click", () => this.cashOut());
        this.ui.laneLeftBtn.addEventListener("click", () => this.moveLane(-1));
        this.ui.laneRightBtn.addEventListener("click", () => this.moveLane(1));
        this.ui.startBtn.addEventListener("click", () => this.startRun());
        this.ui.vehicleCarBtn?.addEventListener("click", () => this.setVehicle("car"));
        this.ui.vehicleBikeBtn?.addEventListener("click", () => this.setVehicle("bike"));
        this.ui.saveScoreBtn.addEventListener("click", () => this.saveScore(false));
        this.ui.playAgainBtn.addEventListener("click", () => this.playAgain());
        this.ui.newRacerBtn?.addEventListener("click", () => this.newRacer());
        this.ui.resetBoardBtn.addEventListener("click", () => this.resetBoard());
        this.ui.mobileBoardBtn?.addEventListener("click", () => this.setMobileBoardOpen(!this.mobileBoardOpen));
        this.ui.closeBoardBtn?.addEventListener("click", () => this.setMobileBoardOpen(false));
        this.ui.downloadCardBtn.addEventListener("click", () => this.downloadCard());
        this.ui.shareCardBtn.addEventListener("click", () => { void this.shareCard(); });
        this.ui.startNameInput.addEventListener("input", () => {
            const name = sanitizeRacerName(this.ui.startNameInput.value);
            if (name !== this.ui.startNameInput.value) this.ui.startNameInput.value = name;
            this.currentPlayerName = name;
        });
        this.ui.startNameInput.addEventListener("blur", () => {
            if (!sanitizeRacerName(this.ui.startNameInput.value)) {
                this.currentPlayerName = this.runFallbackName || allocateBoothCallsign();
                this.ui.startNameInput.value = this.currentPlayerName;
            }
        });
        this.ui.startNameInput.addEventListener("keydown", (event: KeyboardEvent) => {
            if (event.key === "Enter") {
                event.preventDefault();
                this.startRun();
            }
        });
        this.ui.tagInput.addEventListener("input", () => {
            this.noteGameoverActivity();
            const name = sanitizeRacerName(this.ui.tagInput.value);
            if (name !== this.ui.tagInput.value) this.ui.tagInput.value = name;
            if (name) {
                this.currentPlayerName = name;
                if (this.scoreSaved && this.savedEntryId) {
                    this.saveScore(false);
                    return;
                }
            }
            this.renderCardPreview();
        });
        this.ui.tagInput.addEventListener("blur", () => {
            if (!sanitizeRacerName(this.ui.tagInput.value)) {
                const fallback = this.currentPlayerName || this.runFallbackName || allocateBoothCallsign();
                this.ui.tagInput.value = fallback;
                this.saveScore(false);
            }
        });
        this.ui.tagInput.addEventListener("keydown", (event: KeyboardEvent) => {
            if (event.key === "Enter") {
                event.preventDefault();
                this.saveScore(false);
            }
        });
    }
}
