const MUSIC_GAIN = 0.36;
const MENU_MUSIC_GAIN = 0.4;

export class GrayboxAudio {
    private ctx: AudioContext | null = null;
    private muted = false;
    private musicBus: GainNode | null = null;
    private menuMusicBus: GainNode | null = null;
    private masterCompressor: DynamicsCompressorNode | null = null;
    private musicActive = false;
    private menuMusicActive = false;
    private musicStep = 0;
    private menuMusicStep = 0;
    private nextMusicTime = 0;
    private nextMenuMusicTime = 0;
    private musicStage: 1 | 2 | 3 = 1;

    private ensureContext(allowMuted = false): AudioContext | null {
        if (this.muted && !allowMuted) return null;
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            this.ctx = new AudioCtx();
        }
        if (this.ctx.state === "suspended") {
            void this.ctx.resume();
        }
        return this.ctx;
    }

    private getOutputNode(ctx: AudioContext): DynamicsCompressorNode {
        if (!this.masterCompressor) {
            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = -12;
            compressor.knee.value = 6;
            compressor.ratio.value = 16;
            compressor.attack.value = 0.003;
            compressor.release.value = 0.18;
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
        }
    }

    public playCountdown(isFinal = false): void {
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

    public isMuted(): boolean {
        return this.muted;
    }

    public playHit(streak: number): void {
        const ctx = this.ensureContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        // Pitch climbs with streak
        const freq = Math.min(1200, 320 * Math.pow(1.09, streak));
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.09);

        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

        osc.connect(gain);
        gain.connect(this.getOutputNode(ctx));
        osc.start(now);
        osc.stop(now + 0.11);
    }

    public playCashOut(): void {
        const ctx = this.ensureContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const notes = [261.63, 392.0]; // C4 + G4 fifth chord

        for (const freq of notes) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, now);

            gain.gain.setValueAtTime(0.16, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

            osc.connect(gain);
            gain.connect(this.getOutputNode(ctx));
            osc.start(now);
            osc.stop(now + 0.28);
        }
    }

    public playChoke(): void {
        const ctx = this.ensureContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(135, now);
        osc.frequency.linearRampToValueAtTime(75, now + 0.25);

        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

        osc.connect(gain);
        gain.connect(this.getOutputNode(ctx));
        osc.start(now);
        osc.stop(now + 0.27);
    }

    public playDrain(): void {
        const ctx = this.ensureContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(460, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.16);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        gain.connect(this.getOutputNode(ctx));
        osc.start(now);
        osc.stop(now + 0.18);
    }

    public playNearMiss(): void {
        const ctx = this.ensureContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(560, now);
        osc.frequency.exponentialRampToValueAtTime(980, now + 0.085);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(gain);
        gain.connect(this.getOutputNode(ctx));
        osc.start(now);
        osc.stop(now + 0.1);
    }

    public playFinishWarning(): void {
        const ctx = this.ensureContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(784, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.075);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        osc.connect(gain);
        gain.connect(this.getOutputNode(ctx));
        osc.start(now);
        osc.stop(now + 0.085);
    }

    public startMusic(stage: 1 | 2 | 3 = 1): void {
        const ctx = this.ensureContext(true);
        if (!ctx) return;

        this.musicBus = this.ensureMusicBus(ctx, this.musicBus);
        this.menuMusicActive = false;
        this.musicActive = true;
        this.setBusGain(this.menuMusicBus, 0, ctx.currentTime, 0.12);
        this.setBusGain(this.musicBus, this.muted ? 0 : MUSIC_GAIN, ctx.currentTime, 0.12);
        this.musicStage = stage;
        this.musicStep = 0;
        this.nextMusicTime = ctx.currentTime;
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
        this.setBusGain(this.musicBus, 0, ctx.currentTime, 0.12);
        this.setBusGain(this.menuMusicBus, this.muted ? 0 : MENU_MUSIC_GAIN, ctx.currentTime, 0.12);
        this.menuMusicStep = 0;
        this.nextMenuMusicTime = ctx.currentTime;
        this.updateMenuMusic();
    }

    public updateMusic(stage: 1 | 2 | 3): void {
        if (!this.musicActive) return;
        const ctx = this.ensureContext(true);
        if (!ctx || !this.musicBus) return;

        this.musicStage = stage;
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
        if (this.ctx) {
            this.setBusGain(this.musicBus, 0, this.ctx.currentTime, 0.04);
            this.setBusGain(this.menuMusicBus, 0, this.ctx.currentTime, 0.04);
        }
    }

    public accentMusic(event: "hit" | "nearMiss" | "cashOut" | "drain" | "wipeout"): void {
        if (!this.musicActive) return;
        const ctx = this.ensureContext(true);
        if (!ctx || !this.musicBus) return;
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