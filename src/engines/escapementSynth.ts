import { ExtendedProceduralAudioFoley } from '../audio/aetherAnechoicFoley';

/**
 * Swiss Mechanical Lever Escapement Acoustic Controller backed by the Wave 13
 * Pooled 9-Node Procedural WebAudio Foley Engine (`aetherAnechoicFoley.ts` v2.2).
 *
 * - Strictly muted by default; `AudioContext` NEVER instantiated until user gesture (`start()` / `toggleFromGesture()`).
 * - Zero `AudioNode` allocations across 10,000+ Swiss 3-impulse escapement beats & crown/pusher clicks.
 * - Headless-browser, Playwright, and Node/SSR safe.
 */
export class EscapementSynth {
  private readonly foley: ExtendedProceduralAudioFoley;
  private timerId: number | null = null;
  private running = false;
  private frequencyHz = 4.0;
  private beatErrorMs = 0.1;

  constructor() {
    this.foley = new ExtendedProceduralAudioFoley('chronos-escapement');
    this.foley.attachVisibilityGuard();
  }

  public isRunning(): boolean {
    return this.running && !this.foley.isMuted;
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

  private hasAudioContextSupport(): boolean {
    if (typeof globalThis === 'undefined') return false;
    const g = globalThis as unknown as {
      AudioContext?: unknown;
      webkitAudioContext?: unknown;
    };
    return typeof g.AudioContext === 'function' || typeof g.webkitAudioContext === 'function';
  }

  private startLoop(): void {
    if (typeof window === 'undefined') return;
    this.stopLoopOnly();
    const intervalMs = Math.max(40, Math.round(1000 / (this.frequencyHz * 2)));
    this.timerId = window.setInterval(() => {
      if (!this.running || this.foley.isMuted) return;
      this.foley.update({
        rateHz: this.frequencyHz,
        beatErrorMs: this.beatErrorMs,
      });
    }, intervalMs);
  }

  private stopLoopOnly(): void {
    if (this.timerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public async unlockFromGesture(): Promise<boolean> {
    if (!this.hasAudioContextSupport()) return false;
    const unlocked = await this.foley.unlockFromGesture();
    if (!unlocked) {
      this.running = false;
      this.stopLoopOnly();
      return false;
    }
    this.running = true;
    this.foley.update({
      rateHz: this.frequencyHz,
      beatErrorMs: this.beatErrorMs,
    });
    this.startLoop();
    return true;
  }

  public start(): boolean {
    if (!this.hasAudioContextSupport()) return false;
    if (this.running && !this.foley.isMuted) return true;
    void this.unlockFromGesture();
    return !this.foley.isMuted;
  }

  public stop(): void {
    this.running = false;
    this.stopLoopOnly();
    this.foley.mute();
  }

  public toggle(): boolean {
    if (this.isRunning()) {
      this.stop();
      return false;
    }
    return this.start();
  }

  public async toggleFromGesture(): Promise<boolean> {
    if (this.isRunning()) {
      this.stop();
      return false;
    }
    return this.unlockFromGesture();
  }

  /** Pooled 4-step crown ratchet burst (0 new AudioNode allocations). */
  public playCrownClick(): void {
    this.foley.triggerTactileClick('crown');
  }

  /** Pooled column-wheel chronograph pusher snap (0 new AudioNode allocations). */
  public playPusherClick(): void {
    this.foley.triggerTactileClick('pusher');
  }

  public dispose(): void {
    this.stopLoopOnly();
    this.running = false;
    void this.foley.dispose();
  }
}

export const escapementSynth = new EscapementSynth();
