import type { VehicleType } from "./highwayGeometry";

const MUSIC_GAIN = 0.3;
const MENU_MUSIC_GAIN = 0.36;
const ENGINE_GAIN = 0.11;
const STAGE_MUSIC_RATES: readonly [number, number, number] = [1.0, 1.025, 1.05];
const CAR_MIN_ENGINE_RATE = 0.9;
const CAR_MAX_ENGINE_RATE = 1.45;
const BIKE_MIN_ENGINE_RATE = 1.02;
const BIKE_MAX_ENGINE_RATE = 1.52;
const LOOP_KEYS = new Set<AudioAssetKey>(["bgmMenu", "bgmRace", "engineLoop"]);
type SfxCooldownKey = AudioAssetKey | "steer" | "pickup" | "nearMiss" | "drain" | "wipeout" | "cashOut" | "warning";
const SFX_COOLDOWNS: Partial<Record<SfxCooldownKey, number>> = {
    steer: 0.14,
    pickup: 0.07,
    nearMiss: 0.18,
    drain: 0.18,
    wipeout: 0.22,
    cashOut: 0.16,
    warning: 0.45,
    countdown: 0.08,
    launch: 0.08,
};
const SFX_MAX_DURATIONS: Partial<Record<AudioAssetKey, number>> = {
    countdown: 0.32,
    launch: 0.75,
};

export const AUDIO_ASSET_PATHS = {
    bgmMenu: "/audio/bgm-menu.ogg",
    bgmRace: "/audio/bgm-race.ogg",
    engineLoop: "/audio/engine-loop.ogg",
    countdown: "/audio/sfx-countdown.ogg",
    launch: "/audio/sfx-launch.ogg",
} as const;

export type AudioAssetKey = keyof typeof AUDIO_ASSET_PATHS;

export class GrayboxAudio {
    private ctx: AudioContext | null = null;
    private muted = false;
    private musicBus: GainNode | null = null;
    private menuMusicBus: GainNode | null = null;
    private engineBus: GainNode | null = null;
    private engineFilter: BiquadFilterNode | null = null;
    private masterCompressor: DynamicsCompressorNode | null = null;
    private musicActive = false;
    private menuMusicActive = false;
    private musicStep = 0;
    private menuMusicStep = 0;
    private nextMusicTime = 0;
    private nextMenuMusicTime = 0;
    private musicStage: 1 | 2 | 3 = 1;
    private preloadStarted = false;
    private readonly buffers = new Map<AudioAssetKey, AudioBuffer>();
    private readonly failedAssets = new Set<AudioAssetKey>();
    private readonly lastPlayedAt = new Map<SfxCooldownKey, number>();
    private readonly stateListeners = new Set<(suspended: boolean) => void>();
    private raceLoopSource: AudioBufferSourceNode | null = null;
    private menuLoopSource: AudioBufferSourceNode | null = null;
    private engineLoopSource: AudioBufferSourceNode | null = null;

    public isSuspended(): boolean {
        return !this.ctx || this.ctx.state === "suspended";
    }

    public onStateChange(listener: (suspended: boolean) => void): () => void {
        this.stateListeners.add(listener);
        return () => {
            this.stateListeners.delete(listener);
        };
    }

    public unlock(): void {
        this.ensureContext(true);
    }

    private notifyStateChange(): void {
        const suspended = this.isSuspended();
        for (const listener of this.stateListeners) {
            listener(suspended);
        }
    }

    private ensureContext(allowMuted = false): AudioContext | null {
        if (this.muted && !allowMuted) return null;
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            this.ctx = new AudioCtx();
            if (typeof this.ctx.addEventListener === "function") {
                this.ctx.addEventListener("statechange", () => this.notifyStateChange());
            }
            this.notifyStateChange();
        }
        if (this.ctx.state === "suspended") {
            const resumeResult = this.ctx.resume();
            if (resumeResult && typeof resumeResult.then === "function") {
                void resumeResult.then(() => this.notifyStateChange()).catch(() => this.notifyStateChange());
            } else {
                this.notifyStateChange();
            }
        }
        this.preloadAssets(this.ctx);
        return this.ctx;
    }

    private supportsBufferPlayback(ctx: AudioContext): boolean {
        return (
            typeof ctx.decodeAudioData === "function" &&
            typeof ctx.createBufferSource === "function" &&
            typeof globalThis.fetch === "function"
        );
    }

    private prepareLoopBuffer(ctx: AudioContext, buffer: AudioBuffer): AudioBuffer {
        if (
            typeof ctx.createBuffer !== "function" ||
            typeof buffer.getChannelData !== "function" ||
            buffer.numberOfChannels <= 0 ||
            buffer.length < 2048
        ) {
            return buffer;
        }
        const fadeSamples = Math.min(Math.floor(buffer.sampleRate * 0.012), Math.floor(buffer.length / 8));
        if (fadeSamples < 16) return buffer;

        let needsSmoothing = false;
        for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
            const data = buffer.getChannelData(ch);
            if (Math.abs(data[0] - data[data.length - 1]) > 0.015) {
                needsSmoothing = true;
                break;
            }
        }
        if (!needsSmoothing) return buffer;

        const outLength = buffer.length - fadeSamples;
        const smooth = ctx.createBuffer(buffer.numberOfChannels, outLength, buffer.sampleRate);
        for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
            const src = buffer.getChannelData(ch);
            const dst = smooth.getChannelData(ch);
            dst.set(src.subarray(0, outLength));
            for (let i = 0; i < fadeSamples; i++) {
                const t = i / fadeSamples;
                dst[i] = src[i] * t + src[outLength + i] * (1 - t);
            }
        }
        return smooth;
    }

    private preloadAssets(ctx: AudioContext): void {
        if (this.preloadStarted || !this.supportsBufferPlayback(ctx)) {
            return;
        }
        this.preloadStarted = true;
        const entries = Object.entries(AUDIO_ASSET_PATHS) as Array<[AudioAssetKey, string]>;
        for (const [key, url] of entries) {
            void globalThis.fetch(url)
                .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(`HTTP ${response.status}`))))
                .then((bytes) => ctx.decodeAudioData(bytes.slice(0)))
                .then((buffer) => {
                    const readyBuffer = LOOP_KEYS.has(key) ? this.prepareLoopBuffer(ctx, buffer) : buffer;
                    this.buffers.set(key, readyBuffer);
                    if (key === "bgmMenu" && this.menuMusicActive) {
                        this.startMenuBufferLoop(ctx);
                    } else if (key === "bgmRace" && this.musicActive) {
                        this.startRaceBufferLoop(ctx);
                    } else if (key === "engineLoop" && this.musicActive) {
                        this.startEngineBufferLoop(ctx);
                    }
                })
                .catch(() => {
                    this.failedAssets.add(key);
                    // Procedural Web Audio synthesis remains active as an offline fallback.
                });
        }
    }

    private getOutputNode(ctx: AudioContext): DynamicsCompressorNode {
        if (!this.masterCompressor) {
            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = -14;
            compressor.knee.value = 12;
            compressor.ratio.value = 6;
            compressor.attack.value = 0.005;
            compressor.release.value = 0.16;
            compressor.connect(ctx.destination);
            this.masterCompressor = compressor;
        }
        return this.masterCompressor;
    }

    public setMuted(muted: boolean): void {
        this.muted = muted;
        if (this.ctx) {
            const now = this.ctx.currentTime;
            this.setBusGain(this.musicBus, !muted && this.musicActive ? MUSIC_GAIN : 0, now, 0.025);
            this.setBusGain(this.menuMusicBus, !muted && this.menuMusicActive ? MENU_MUSIC_GAIN : 0, now, 0.025);
            this.setBusGain(this.engineBus, !muted && this.musicActive ? ENGINE_GAIN : 0, now, 0.025);
        }
    }

    public isMuted(): boolean {
        return this.muted;
    }

    private canTriggerSfx(ctx: AudioContext, key: SfxCooldownKey): boolean {
        const cooldown = SFX_COOLDOWNS[key] ?? 0;
        if (cooldown <= 0) return true;
        const last = this.lastPlayedAt.get(key);
        if (last !== undefined && ctx.currentTime - last < cooldown) {
            return false;
        }
        this.lastPlayedAt.set(key, ctx.currentTime);
        return true;
    }

    private playSample(key: AudioAssetKey, volume: number, playbackRate = 1): "played" | "throttled" | "missing" {
        const ctx = this.ensureContext();
        if (!ctx) return "throttled";
        if (!this.canTriggerSfx(ctx, key)) return "throttled";
        const buffer = this.buffers.get(key);
        if (!buffer || typeof ctx.createBufferSource !== "function") {
            return "missing";
        }
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        const now = ctx.currentTime;
        source.buffer = buffer;
        if (source.playbackRate) {
            source.playbackRate.setValueAtTime(playbackRate, now);
        }
        const naturalDuration = typeof buffer.duration === "number" && buffer.duration > 0
            ? buffer.duration / Math.max(0.5, playbackRate)
            : 0.5;
        const cap = SFX_MAX_DURATIONS[key];
        const playDuration = cap ? Math.min(naturalDuration, cap) : naturalDuration;
        const fadeDuration = Math.min(0.06, playDuration * 0.3);
        const fadeStart = now + Math.max(0.01, playDuration - fadeDuration);
        const stopTime = now + Math.max(0.02, playDuration);
        gain.gain.setValueAtTime(volume, now);
        gain.gain.setValueAtTime(volume, fadeStart);
        gain.gain.linearRampToValueAtTime(0.0001, stopTime);
        source.connect(gain);
        gain.connect(this.getOutputNode(ctx));
        source.start(now);
        if (typeof source.stop === "function") {
            source.stop(stopTime + 0.01);
        }
        return "played";
    }

    public playCountdown(isFinal = false): void {
        const sampleState = this.playSample(isFinal ? "launch" : "countdown", isFinal ? 0.26 : 0.22, isFinal ? 1.0 : 1);
        if (sampleState !== "missing") {
            return;
        }
        const ctx = this.ensureContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const duration = isFinal ? 0.16 : 0.1;

        osc.type = "sine";
        osc.frequency.setValueAtTime(isFinal ? 880 : 520, now);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        osc.connect(gain);
        gain.connect(this.getOutputNode(ctx));
        osc.start(now);
        osc.stop(now + duration);
    }

    private connectSfxDestination(ctx: AudioContext, cutoffHz?: number): AudioNode {
        const out = this.getOutputNode(ctx);
        if (!cutoffHz || typeof ctx.createBiquadFilter !== "function") {
            return out;
        }
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(cutoffHz, ctx.currentTime);
        filter.Q?.setValueAtTime?.(0.7, ctx.currentTime);
        filter.connect(out);
        return filter;
    }

    private playSynthVoice(
        ctx: AudioContext,
        options: {
            type: OscillatorType;
            startFreq: number;
            endFreq?: number;
            startOffset?: number;
            duration: number;
            volume: number;
            attack?: number;
            cutoffHz?: number;
        }
    ): void {
        const startTime = ctx.currentTime + (options.startOffset ?? 0);
        const attack = Math.min(options.attack ?? 0.008, options.duration * 0.35);
        const endTime = startTime + options.duration;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const dest = this.connectSfxDestination(ctx, options.cutoffHz);

        osc.type = options.type;
        osc.frequency.setValueAtTime(options.startFreq, startTime);
        if (options.endFreq !== undefined && options.endFreq !== options.startFreq) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(24, options.endFreq), endTime);
        }

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(options.volume, startTime + attack);
        gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(startTime);
        osc.stop(endTime + 0.01);
    }

    public playSteer(): void {
        const ctx = this.ensureContext();
        if (!ctx || !this.canTriggerSfx(ctx, "steer")) return;
        this.playSynthVoice(ctx, {
            type: "sine",
            startFreq: 185,
            endFreq: 255,
            duration: 0.055,
            volume: 0.05,
            attack: 0.006,
            cutoffHz: 900,
        });
    }

    public playHit(streak: number): void {
        const ctx = this.ensureContext();
        if (!ctx || !this.canTriggerSfx(ctx, "pickup")) return;

        // Warm musical pentatonic chime that rises gently with streak (never shrill).
        const semitoneSteps = [0, 2, 4, 7, 9, 12, 14, 16];
        const step = semitoneSteps[Math.min(semitoneSteps.length - 1, Math.max(0, streak - 1))];
        const baseFreq = Math.min(740, 392 * Math.pow(2, step / 12));

        this.playSynthVoice(ctx, {
            type: "sine",
            startFreq: baseFreq,
            endFreq: baseFreq * 1.25,
            duration: 0.13,
            volume: 0.14,
            attack: 0.006,
            cutoffHz: 1800,
        });
        this.playSynthVoice(ctx, {
            type: "triangle",
            startFreq: baseFreq * 1.5,
            endFreq: baseFreq * 1.5,
            startOffset: 0.035,
            duration: 0.12,
            volume: 0.075,
            attack: 0.006,
            cutoffHz: 1800,
        });
    }

    public playCashOut(): void {
        const ctx = this.ensureContext();
        if (!ctx || !this.canTriggerSfx(ctx, "cashOut")) return;

        // Clean 3-note vault lock-in chord (C5 -> E5 -> G5).
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((freq, idx) => {
            this.playSynthVoice(ctx, {
                type: idx === 2 ? "triangle" : "sine",
                startFreq: freq,
                startOffset: idx * 0.045,
                duration: 0.22,
                volume: idx === 2 ? 0.11 : 0.13,
                attack: 0.008,
                cutoffHz: 2200,
            });
        });
    }

    public playChoke(): void {
        const ctx = this.ensureContext();
        if (!ctx || !this.canTriggerSfx(ctx, "wipeout")) return;

        // Deep, punchy low-end bumper thud + warm filtered drop (zero harsh static).
        this.playSynthVoice(ctx, {
            type: "sine",
            startFreq: 155,
            endFreq: 42,
            duration: 0.28,
            volume: 0.24,
            attack: 0.006,
            cutoffHz: 480,
        });
        this.playSynthVoice(ctx, {
            type: "triangle",
            startFreq: 210,
            endFreq: 64,
            duration: 0.22,
            volume: 0.12,
            attack: 0.008,
            cutoffHz: 520,
        });
    }

    public playDrain(): void {
        const ctx = this.ensureContext();
        if (!ctx || !this.canTriggerSfx(ctx, "drain")) return;

        // Smooth EMP power-dip bump (replaces the 2.25 kHz tire-skid screech).
        this.playSynthVoice(ctx, {
            type: "triangle",
            startFreq: 290,
            endFreq: 128,
            duration: 0.17,
            volume: 0.13,
            attack: 0.006,
            cutoffHz: 850,
        });
        this.playSynthVoice(ctx, {
            type: "sine",
            startFreq: 145,
            endFreq: 72,
            duration: 0.15,
            volume: 0.14,
            attack: 0.005,
            cutoffHz: 600,
        });
    }

    public playNearMiss(): void {
        const ctx = this.ensureContext();
        if (!ctx || !this.canTriggerSfx(ctx, "nearMiss")) return;

        // Subtle silky Doppler pass cue (replaces the 2.4 kHz sci-fi hiss).
        this.playSynthVoice(ctx, {
            type: "sine",
            startFreq: 460,
            endFreq: 720,
            duration: 0.1,
            volume: 0.1,
            attack: 0.01,
            cutoffHz: 1600,
        });
    }

    public playFinishWarning(): void {
        const ctx = this.ensureContext();
        if (!ctx || !this.canTriggerSfx(ctx, "warning")) return;

        this.playSynthVoice(ctx, {
            type: "sine",
            startFreq: 660,
            endFreq: 587.33,
            duration: 0.095,
            volume: 0.09,
            attack: 0.006,
            cutoffHz: 1600,
        });
    }

    public startMusic(stage: 1 | 2 | 3 = 1): void {
        const ctx = this.ensureContext(true);
        if (!ctx) return;

        this.musicBus = this.ensureMusicBus(ctx, this.musicBus);
        this.menuMusicActive = false;
        this.musicActive = true;
        this.stopMenuBufferLoop();
        this.setBusGain(this.menuMusicBus, 0, ctx.currentTime, 0.12);
        this.setBusGain(this.musicBus, this.muted ? 0 : MUSIC_GAIN, ctx.currentTime, 0.12);
        this.musicStage = stage;
        this.musicStep = 0;
        this.nextMusicTime = ctx.currentTime;
        this.startRaceBufferLoop(ctx);
        this.startEngineBufferLoop(ctx);
        this.updateMusic(stage);
    }

    public startMenuMusic(): void {
        const ctx = this.ensureContext(true);
        if (!ctx) return;

        this.menuMusicBus = this.ensureMusicBus(ctx, this.menuMusicBus);
        if (this.menuMusicActive) {
            this.updateMenuMusic();
            return;
        }

        this.musicActive = false;
        this.menuMusicActive = true;
        this.stopRaceBufferLoop();
        this.stopEngineBufferLoop(ctx);
        this.setBusGain(this.musicBus, 0, ctx.currentTime, 0.12);
        this.setBusGain(this.menuMusicBus, this.muted ? 0 : MENU_MUSIC_GAIN, ctx.currentTime, 0.12);
        this.menuMusicStep = 0;
        this.nextMenuMusicTime = ctx.currentTime;
        this.startMenuBufferLoop(ctx);
        this.updateMenuMusic();
    }

    public updateEngine(speed: number, streak: number, steering = 0, vehicle: VehicleType = "car"): void {
        if (!this.musicActive || !this.ctx || !this.engineLoopSource) return;
        const speedNorm = Math.max(0, Math.min(1, (speed - 320) / 630));
        const streakBoost = Math.min(0.14, Math.max(0, streak) * 0.018);
        const steerDelta = Math.min(0.02, Math.abs(steering) * 0.02);
        const isBike = vehicle === "bike";
        const minRate = isBike ? BIKE_MIN_ENGINE_RATE : CAR_MIN_ENGINE_RATE;
        const maxRate = isBike ? BIKE_MAX_ENGINE_RATE : CAR_MAX_ENGINE_RATE;
        const rateSpan = isBike ? 0.34 : 0.39;
        const targetRate = Math.min(
            maxRate,
            Math.max(minRate, minRate + speedNorm * rateSpan + streakBoost + steerDelta)
        );
        if (this.engineLoopSource.playbackRate) {
            this.engineLoopSource.playbackRate.setTargetAtTime(targetRate, this.ctx.currentTime, 0.14);
        }
        if (this.engineFilter?.frequency) {
            const targetFreq = isBike
                ? Math.min(1350, 560 + speedNorm * 640 + Math.min(150, Math.max(0, streak) * 18))
                : Math.min(1200, 480 + speedNorm * 580 + Math.min(140, Math.max(0, streak) * 16));
            this.engineFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.14);
        }
    }

    public updateMusic(stage: 1 | 2 | 3): void {
        if (!this.musicActive) return;
        const ctx = this.ensureContext(true);
        if (!ctx || !this.musicBus) return;

        this.musicStage = stage;
        if (this.raceLoopSource) {
            const stageRate = STAGE_MUSIC_RATES[stage - 1];
            this.raceLoopSource.playbackRate?.setTargetAtTime?.(stageRate, ctx.currentTime, 0.22);
            return;
        }
        if (this.supportsBufferPlayback(ctx) && !this.failedAssets.has("bgmRace")) {
            return;
        }
        const beatsPerMinute = [94, 112, 132][stage - 1];
        const stepDuration = 60 / beatsPerMinute / 2;
        const scheduleThrough = ctx.currentTime + 0.12;
        if (this.nextMusicTime < ctx.currentTime - stepDuration) {
            this.nextMusicTime = ctx.currentTime;
        }
        while (this.nextMusicTime <= scheduleThrough) {
            this.scheduleMusicStep(this.nextMusicTime, stepDuration);
            this.nextMusicTime += stepDuration;
        }
    }

    public updateMenuMusic(): void {
        if (!this.menuMusicActive) return;
        const ctx = this.ensureContext(true);
        if (!ctx || !this.menuMusicBus) return;
        if (this.menuLoopSource) {
            return;
        }
        if (this.supportsBufferPlayback(ctx) && !this.failedAssets.has("bgmMenu")) {
            return;
        }

        const beatDuration = 60 / 68;
        const scheduleThrough = ctx.currentTime + 0.12;
        if (this.nextMenuMusicTime < ctx.currentTime - beatDuration) {
            this.nextMenuMusicTime = ctx.currentTime;
        }
        while (this.nextMenuMusicTime <= scheduleThrough) {
            this.scheduleMenuMusicStep(this.nextMenuMusicTime, beatDuration);
            this.nextMenuMusicTime += beatDuration;
        }
    }

    public stopMusic(): void {
        this.musicActive = false;
        this.menuMusicActive = false;
        this.stopRaceBufferLoop();
        this.stopMenuBufferLoop();
        if (this.ctx) {
            this.stopEngineBufferLoop(this.ctx);
            this.setBusGain(this.musicBus, 0, this.ctx.currentTime, 0.04);
            this.setBusGain(this.menuMusicBus, 0, this.ctx.currentTime, 0.04);
        }
    }

    public accentMusic(event: "hit" | "nearMiss" | "cashOut" | "drain" | "wipeout"): void {
        if (!this.musicActive) return;
        const ctx = this.ensureContext(true);
        if (!ctx || !this.musicBus) return;
        if (this.raceLoopSource || (this.supportsBufferPlayback(ctx) && !this.failedAssets.has("bgmRace"))) {
            return;
        }
        const frequency = event === "cashOut"
            ? 880
            : event === "nearMiss"
                ? 740
                : event === "wipeout"
                    ? 146
                    : event === "drain"
                        ? 220
                        : 660;
        this.scheduleTone(frequency, ctx.currentTime, event === "wipeout" ? 0.12 : 0.075, "triangle");
    }

    private startRaceBufferLoop(ctx: AudioContext): void {
        const buffer = this.buffers.get("bgmRace");
        if (!buffer || !this.musicBus || this.raceLoopSource || typeof ctx.createBufferSource !== "function") {
            return;
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const stageRate = STAGE_MUSIC_RATES[this.musicStage - 1];
        source.playbackRate?.setValueAtTime?.(stageRate, ctx.currentTime);
        source.connect(this.musicBus);
        source.start(ctx.currentTime);
        this.raceLoopSource = source;
    }

    private stopRaceBufferLoop(): void {
        if (!this.raceLoopSource) return;
        try {
            this.raceLoopSource.stop();
        } catch {
            // Already stopped.
        }
        this.raceLoopSource = null;
    }

    private startMenuBufferLoop(ctx: AudioContext): void {
        const buffer = this.buffers.get("bgmMenu");
        if (!buffer || !this.menuMusicBus || this.menuLoopSource || typeof ctx.createBufferSource !== "function") {
            return;
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(this.menuMusicBus);
        source.start(ctx.currentTime);
        this.menuLoopSource = source;
    }

    private stopMenuBufferLoop(): void {
        if (!this.menuLoopSource) return;
        try {
            this.menuLoopSource.stop();
        } catch {
            // Already stopped.
        }
        this.menuLoopSource = null;
    }

    private startEngineBufferLoop(ctx: AudioContext): void {
        const buffer = this.buffers.get("engineLoop");
        if (!buffer || this.engineLoopSource || typeof ctx.createBufferSource !== "function") {
            return;
        }
        this.engineBus = this.ensureMusicBus(ctx, this.engineBus);
        this.setBusGain(this.engineBus, this.muted ? 0 : ENGINE_GAIN, ctx.currentTime, 0.08);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.playbackRate?.setValueAtTime?.(CAR_MIN_ENGINE_RATE, ctx.currentTime);
        if (typeof ctx.createBiquadFilter === "function") {
            if (!this.engineFilter) {
                const filter = ctx.createBiquadFilter();
                filter.type = "lowpass";
                filter.frequency.setValueAtTime(520, ctx.currentTime);
                filter.Q?.setValueAtTime?.(0.7, ctx.currentTime);
                filter.connect(this.engineBus);
                this.engineFilter = filter;
            }
            source.connect(this.engineFilter);
        } else {
            source.connect(this.engineBus);
        }
        source.start(ctx.currentTime);
        this.engineLoopSource = source;
    }

    private stopEngineBufferLoop(ctx: AudioContext): void {
        if (this.engineBus) {
            this.setBusGain(this.engineBus, 0, ctx.currentTime, 0.05);
        }
        if (!this.engineLoopSource) return;
        try {
            this.engineLoopSource.stop();
        } catch {
            // Already stopped.
        }
        this.engineLoopSource = null;
    }

    private scheduleMusicStep(time: number, stepDuration: number): void {
        const stageRoot = [55, 61.74, 73.42][this.musicStage - 1];
        const scale = [0, 3, 7, 10, 7, 3, 12, 10];
        const note = stageRoot * Math.pow(2, scale[this.musicStep % scale.length] / 12);
        if (this.musicStep % 4 === 0) {
            this.scheduleTone(stageRoot, time, stepDuration * 1.7, "triangle", 0.11);
            this.scheduleTone(stageRoot * 2, time, 0.12, "sine", 0.055, true);
        }
        if (this.musicStep % 2 === 1 || this.musicStage > 1) {
            this.scheduleTone(note * 2, time, stepDuration * 0.72, "square", this.musicStage === 3 ? 0.045 : 0.03);
        }
        this.musicStep = (this.musicStep + 1) % 16;
    }

    private scheduleMenuMusicStep(time: number, beatDuration: number): void {
        const bus = this.menuMusicBus;
        if (!bus) return;
        const root = 110;
        const scale = [0, 5, 7, 10, 7, 5, 3, 10];
        const note = root * Math.pow(2, scale[this.menuMusicStep % scale.length] / 12);
        this.schedulePad(root / 2, time, beatDuration * 1.65, "sine", 0.11, bus);
        this.schedulePad(note, time, beatDuration * 1.25, "triangle", 0.16, bus);
        if (this.menuMusicStep % 2 === 0) {
            this.schedulePad(note * 2, time, beatDuration * 0.62, "sine", 0.07, bus);
        }
        this.menuMusicStep = (this.menuMusicStep + 1) % scale.length;
    }

    private ensureMusicBus(ctx: AudioContext, existing: GainNode | null): GainNode {
        if (existing) return existing;
        const bus = ctx.createGain();
        bus.gain.setValueAtTime(0, ctx.currentTime);
        bus.connect(this.getOutputNode(ctx));
        return bus;
    }

    private setBusGain(bus: GainNode | null, value: number, now: number, timeConstant: number): void {
        if (!bus) return;
        bus.gain.cancelScheduledValues(now);
        bus.gain.setTargetAtTime(value, now, timeConstant);
    }

    private scheduleTone(
        frequency: number,
        time: number,
        duration: number,
        type: OscillatorType,
        volume = 0.07,
        descending = false
    ): void {
        if (!this.ctx || !this.musicBus) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, time);
        if (descending) osc.frequency.exponentialRampToValueAtTime(Math.max(32, frequency * 0.48), time + duration);
        gain.gain.setValueAtTime(volume, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
        osc.connect(gain);
        gain.connect(this.musicBus);
        osc.start(time);
        osc.stop(time + duration + 0.01);
    }

    private schedulePad(
        frequency: number,
        time: number,
        duration: number,
        type: OscillatorType,
        volume: number,
        bus: GainNode
    ): void {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, time);
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.exponentialRampToValueAtTime(volume, time + Math.min(0.24, duration * 0.28));
        gain.gain.setValueAtTime(volume, time + duration * 0.56);
        gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
        osc.connect(gain);
        gain.connect(bus);
        osc.start(time);
        osc.stop(time + duration + 0.01);
    }
}

export { GrayboxAudio as StratosAudio };
