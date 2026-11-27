/**
 * Pure Web Audio API Swiss Mechanical Lever Escapement Acoustic Synthesizer.
 * Synthesizes authentic 4Hz (28,800 vph = 8 beats/sec) or 5Hz (36,000 vph = 10 beats/sec)
 * tick-tock impulse acoustics (unlocking -> impulse -> drop) through resonant metallic
 * bandpass filters, plus tactile crown ratchet & column-wheel chronograph pusher clicks.
 *
 * Strictly gated behind explicit user gesture, 100% headless-browser & SSR safe.
 */
export class EscapementSynth {
  private ctx: AudioContext | null = null;
  private timerId: number | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private running = false;
  private frequencyHz = 4.0;
  private beatIndex = 0;
  private beatErrorMs = 0.1;

  public isRunning(): boolean {
    return this.running;
  }

  public getFrequencyHz(): number {
    return this.frequencyHz;
  }

  public setFrequencyHz(hz: number): void {
    const next = hz >= 4.5 ? 5.0 : 4.0;
    if (this.frequencyHz === next) return;
    this.frequencyHz = next;
    if (this.running) {
      this.stopLoopOnly();
      this.startLoop();
    }
  }

  public setBeatErrorMs(ms: number): void {
    this.beatErrorMs = Math.max(0, Math.min(2.0, ms));
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      if (!this.noiseBuffer && this.ctx) {
        const len = Math.floor(this.ctx.sampleRate * 0.02);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) {
          // Exponentially decaying crisp transient noise
          const env = Math.exp((-i / len) * 6.5);
          data[i] = (Math.random() * 2 - 1) * env;
        }
        this.noiseBuffer = buf;
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /**
   * Triggers one authentic Swiss lever escapement impulse beat (tick or tock).
   * Models ruby pallet fork unlocking, impulse jewel strike, and banking pin lock.
   */
  private triggerBeat(isTick: boolean): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime + (isTick ? 0 : this.beatErrorMs / 1000);

    // 1. Metallic resonant impulse click (filtered transient noise)
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isTick ? 3650 : 3280, now);
      bp.Q.setValueAtTime(6.8, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(isTick ? 0.16 : 0.135, now + 0.0008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);

      src.start(now);
      src.stop(now + 0.018);
    }

    // 2. High-frequency ruby/steel harmonic ping (micro-ringing of escape wheel tooth)
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isTick ? 6200 : 5750, now + 0.0022);
    osc.frequency.exponentialRampToValueAtTime(isTick ? 2800 : 2500, now + 0.012);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, now + 0.002);
    oscGain.gain.linearRampToValueAtTime(0.032, now + 0.0028);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.013);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now + 0.002);
    osc.stop(now + 0.015);
  }

  private startLoop(): void {
    if (typeof window === 'undefined') return;
    // 4Hz = 8 beats/sec = 125ms interval; 5Hz = 10 beats/sec = 100ms interval
    const intervalMs = Math.round(1000 / (this.frequencyHz * 2));
    this.timerId = window.setInterval(() => {
      const isTick = this.beatIndex % 2 === 0;
      this.beatIndex += 1;
      this.triggerBeat(isTick);
    }, intervalMs);
  }

  private stopLoopOnly(): void {
    if (this.timerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public start(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (this.running) return true;
    this.running = true;
    this.triggerBeat(true);
    this.beatIndex = 1;
    this.startLoop();
    return true;
  }

  public stop(): void {
    this.running = false;
    this.stopLoopOnly();
  }

  public toggle(): boolean {
    if (this.running) {
      this.stop();
      return false;
    }
    return this.start();
  }

  /**
   * Plays a brief crisp crown-winding ratchet click burst (only if audio context is unlocked).
   */
  public playCrownClick(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const base = ctx.currentTime;
    for (let i = 0; i < 4; i += 1) {
      const t = base + i * 0.038;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2200 + i * 180, t);
      osc.frequency.exponentialRampToValueAtTime(900, t + 0.014);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2600, t);
      bp.Q.setValueAtTime(3.2, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.0015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);

      osc.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.02);
    }
  }

  /**
   * Plays a tactile column-wheel chronograph pusher snap click.
   */
  public playPusherClick(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1650, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.024);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.09, t + 0.001);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.03);
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.noiseBuffer = null;
  }
}

export const escapementSynth = new EscapementSynth();
