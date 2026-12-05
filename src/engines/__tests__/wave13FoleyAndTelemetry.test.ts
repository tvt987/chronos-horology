import { describe, expect, it } from 'vitest';
import { ExtendedProceduralAudioFoley } from '../../audio/aetherAnechoicFoley';
import {
  ClientPerfTelemetryGuard,
  assertRule14Consistency,
  formatTelemetryPill,
} from '../../utils/clientPerfTelemetryGuard';

describe('Wave 13 Pooled 9-Node Procedural Foley Engine (aetherAnechoicFoley v2.2)', () => {
  it('stays muted by default and never instantiates AudioContext before unlockFromGesture()', () => {
    let ctorCalls = 0;
    const orig = (globalThis as Record<string, unknown>).AudioContext;
    (globalThis as Record<string, unknown>).AudioContext = class MockCtx {
      constructor() {
        ctorCalls += 1;
      }
    };

    try {
      const foley = new ExtendedProceduralAudioFoley('chronos-escapement');
      expect(foley.isMuted).toBe(true);
      expect(foley.hasAllocatedGraph).toBe(false);
      foley.update({ rateHz: 4.0, beatErrorMs: 0.1 });
      foley.triggerTactileClick('crown');
      foley.triggerTactileClick('pusher');
      expect(ctorCalls).toBe(0);
    } finally {
      (globalThis as Record<string, unknown>).AudioContext = orig;
    }
  });

  it('allocates exact 9-node pooled AudioGraph once on gesture unlock and 0 extra nodes across 200+ ticks & clicks', async () => {
    let gainCount = 0;
    let oscCount = 0;
    let filterCount = 0;
    let bufSrcCount = 0;
    let mockNow = 0;

    const makeParam = () => ({
      setValueAtTime: () => {},
      setTargetAtTime: () => {},
      linearRampToValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
      cancelScheduledValues: () => {},
    });

    const orig = (globalThis as Record<string, unknown>).AudioContext;
    (globalThis as Record<string, unknown>).AudioContext = class MockAudioContext {
      sampleRate = 48000;
      state: AudioContextState = 'running';
      destination = {};
      get currentTime() {
        return mockNow;
      }
      async resume() {
        this.state = 'running';
      }
      async close() {
        this.state = 'closed';
      }
      createBuffer(_ch: number, len: number) {
        return {
          getChannelData: () => new Float32Array(len),
        };
      }
      createGain() {
        gainCount += 1;
        return { gain: makeParam(), connect: () => {}, disconnect: () => {} };
      }
      createOscillator() {
        oscCount += 1;
        return {
          type: 'sine',
          frequency: makeParam(),
          connect: () => {},
          disconnect: () => {},
          start: () => {},
          stop: () => {},
        };
      }
      createBiquadFilter() {
        filterCount += 1;
        return {
          type: 'bandpass',
          frequency: makeParam(),
          Q: makeParam(),
          connect: () => {},
          disconnect: () => {},
        };
      }
      createBufferSource() {
        bufSrcCount += 1;
        return {
          buffer: null,
          loop: false,
          connect: () => {},
          disconnect: () => {},
          start: () => {},
          stop: () => {},
        };
      }
    };

    try {
      const foley = new ExtendedProceduralAudioFoley('chronos-escapement');
      const unlocked = await foley.unlockFromGesture();
      expect(unlocked).toBe(true);
      expect(foley.isMuted).toBe(false);

      // Exact 9-node pool: 4 Gains + 2 Oscillators + 2 BiquadFilters + 1 BufferSource = 9 nodes!
      const totalNodes = gainCount + oscCount + filterCount + bufSrcCount;
      expect(totalNodes).toBe(9);

      for (let i = 0; i < 200; i += 1) {
        mockNow += 0.13;
        foley.update({ rateHz: i < 100 ? 4.0 : 5.0, beatErrorMs: 0.15 });
        if (i % 40 === 0) foley.triggerTactileClick('crown');
        if (i % 55 === 0) foley.triggerTactileClick('pusher');
      }

      // Zero new AudioNode allocations across 200+ ticks & tactile clicks!
      expect(gainCount + oscCount + filterCount + bufSrcCount).toBe(9);

      foley.mute();
      expect(foley.isMuted).toBe(true);
      await foley.dispose();
      expect(foley.isDisposed).toBe(true);
    } finally {
      (globalThis as Record<string, unknown>).AudioContext = orig;
    }
  });
});

describe('Wave 14 ClientPerfTelemetryGuard (skipFirstN: 5 & Rule 14 Consistency)', () => {
  it('skips first 5 shader-warmup frames and publishes 60 FPS · <6ms | SW on frame 6 via direct DOM textContent', () => {
    const domTarget = { textContent: null as string | null };
    const guard = new ClientPerfTelemetryGuard({
      skipFirstN: 5,
      windowSize: 16,
      domUpdateStride: 4,
      tierLabel: 'SW',
    });
    guard.bindElement(domTarget);
    expect(domTarget.textContent).toBe('WARMUP | SW');

    // Warmup frames 1..5 (e.g. heavy shader compilation) are skipped cleanly
    for (let i = 0; i < 5; i += 1) {
      guard.beginFrame(i * 100);
      const recorded = guard.endFrame(i * 100 + 42.0);
      expect(recorded).toBe(false);
      expect(guard.getSnapshot().sampleCount).toBe(0);
    }
    expect(guard.getSnapshot().warmupFramesSkipped).toBe(5);
    expect(guard.getSnapshot().warmingUp).toBe(false);

    // Frame 6: steady-state 2.4ms CPU render work -> immediate sampleCount = 1 & DOM flush!
    guard.beginFrame(600);
    expect(guard.endFrame(602.4)).toBe(true);

    const snap = guard.getSnapshot();
    expect(snap.sampleCount).toBe(1);
    expect(snap.displayedFps).toBe(60);
    expect(snap.displayedMs).toBeCloseTo(2.4, 1);
    expect(assertRule14Consistency(snap.displayedFps, snap.displayedMs)).toBe(true);
    expect(domTarget.textContent).toBe('60 FPS \u00B7 2.4ms | SW');

    // Pause / resume transitions cleanly
    guard.setPaused(true);
    expect(domTarget.textContent).toBe('0 FPS \u00B7 PAUSED | SW');
    expect(formatTelemetryPill(guard.getSnapshot())).toBe('0 FPS \u00B7 PAUSED | SW');

    guard.setPaused(false);
    expect(domTarget.textContent).toBe('60 FPS \u00B7 2.4ms | SW');
    guard.dispose();
  });
});
