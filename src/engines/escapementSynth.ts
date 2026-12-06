import { ExtendedProceduralAudioFoley } from '../audio/aetherAnechoicFoley';

export type EscapementStateListener = (running: boolean) => void;

/**
 * Swiss Mechanical Lever Escapement Acoustic Controller backed by the Wave 13
 * Pooled 9-Node Procedural WebAudio Foley Engine (`aetherAnechoicFoley.ts` v2.2)
 * and Wave 19C Auto-Silence Lifecycle Guards.
 *
 * - Strictly opt-in muted by default (`Sound: OFF`); `AudioContext` NEVER instantiated
 *   until explicit user gesture (`start()` / `unlockFromGesture()` / `toggleFromGesture()`).
 * - Automatically silences on `document.hidden` (`visibilitychange`), `tvt:pause-bg-webgl`
 *   (`{ detail: { paused: true } }`), and Docs / modal open, syncing subscribers immediately.
 * - Zero `AudioNode` allocations across 10,000+ Swiss 3-impulse escapement beats & crown/pusher clicks.
 * - Headless-browser, Playwright, and Node/SSR safe with zero uncaught errors.
 */
export class EscapementSynth {
  private readonly foley: ExtendedProceduralAudioFoley;
  private readonly listeners = new Set<EscapementStateListener>();
  private timerId: number | null = null;
  private running = false;
  private frequencyHz = 4.0;
  private beatErrorMs = 0.1;
  private detachLifecycleGuards: (() => void) | null = null;

  constructor() {
    this.foley = new ExtendedProceduralAudioFoley('chronos-escapement');
    this.foley.attachVisibilityGuard();
    this.attachLifecycleAutoSilence();
  }

  private notifyListeners(): void {
    const active = this.isRunning();
    for (const listener of this.listeners) {
      try {
        listener(active);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  private attachLifecycleAutoSilence(): void {
    const cleanups: Array<() => void> = [];

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      const onVisibilityChange = () => {
        if (document.hidden && this.running) {
          this.stop();
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      cleanups.push(() => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      });
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onBgPause = (event: Event) => {
        const detail = (event as CustomEvent<{ paused?: boolean }>).detail;
        if (detail?.paused && (this.running || !this.foley.isMuted)) {
          this.stop();
        }
      };
      window.addEventListener('tvt:pause-bg-webgl', onBgPause);
      cleanups.push(() => {
        window.removeEventListener('tvt:pause-bg-webgl', onBgPause);
      });
    }

    this.detachLifecycleGuards = () => {
      for (const cleanup of cleanups) {
        cleanup();
      }
      this.detachLifecycleGuards = null;
    };
  }

  public subscribe(listener: EscapementStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public isRunning(): boolean {
    return this.running && !this.foley.isMuted;
  }

  public hasAllocatedAudioGraph(): boolean {
    return this.foley.hasAllocatedGraph;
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
      if (typeof document !== 'undefined' && document.hidden) {
        this.stop();
        return;
      }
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
    if (!this.hasAudioContextSupport()) {
      this.running = false;
      this.notifyListeners();
      return false;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      this.running = false;
      this.notifyListeners();
      return false;
    }
    let unlocked = false;
    try {
      unlocked = await this.foley.unlockFromGesture();
    } catch {
      unlocked = false;
    }
    if (!unlocked) {
      this.running = false;
      this.stopLoopOnly();
      this.notifyListeners();
      return false;
    }
    this.running = true;
    this.foley.update({
      rateHz: this.frequencyHz,
      beatErrorMs: this.beatErrorMs,
    });
    this.startLoop();
    this.notifyListeners();
    return true;
  }

  public start(): boolean {
    if (!this.hasAudioContextSupport()) return false;
    if (this.running && !this.foley.isMuted) return true;
    void this.unlockFromGesture();
    return !this.foley.isMuted;
  }

  public stop(): void {
    const wasRunning = this.running || !this.foley.isMuted;
    this.running = false;
    this.stopLoopOnly();
    this.foley.mute();
    if (wasRunning) {
      this.notifyListeners();
    }
  }

  public silenceForOverlay(): void {
    this.stop();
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
    if (this.detachLifecycleGuards) {
      this.detachLifecycleGuards();
    }
    this.listeners.clear();
    void this.foley.dispose();
  }
}

export const escapementSynth = new EscapementSynth();
