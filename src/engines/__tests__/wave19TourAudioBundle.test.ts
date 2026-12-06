import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  HOROLOGY_TOUR_STOPS,
  advanceHorologyTour,
  createInitialHorologyTourState,
  getHorologyTourStop,
  getHorologyTourStopLabel,
  getHorologyTourStopShortLabel,
  getHorologyTourStopSubtitle,
  jumpToHorologyTourStop,
  sampleHorologyTourCamera,
  sampleHorologyTourCameraInto,
  smootherStep01,
  startHorologyTour,
  stopHorologyTour,
  toggleHorologyTour,
} from '../horologyTourEngine';
import { EscapementSynth } from '../escapementSynth';
import {
  MAX_EAGER_T0_CHUNKS,
  NON_HERO_PRELOAD_EXCLUDES,
  filterEagerModulePreloadDeps,
  shouldPreloadDependency,
} from '../../utils/bundlePreloadPolicy';

const ROOT_DIR = path.resolve(__dirname, '../../..');

function createMockAudioContextClass(options: {
  throwOnCtor?: boolean;
  rejectResume?: boolean;
} = {}) {
  let ctorCalls = 0;
  let resumeCalls = 0;
  const makeParam = () => ({
    setValueAtTime: () => {},
    setTargetAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    cancelScheduledValues: () => {},
  });

  class MockAudioContext {
    sampleRate = 48000;
    state: AudioContextState = options.rejectResume ? 'suspended' : 'running';
    destination = {};
    currentTime = 1.0;

    constructor() {
      ctorCalls += 1;
      if (options.throwOnCtor) {
        throw new Error('Blocked AudioContext in headless test');
      }
    }

    async resume() {
      resumeCalls += 1;
      if (options.rejectResume) {
        throw new Error('Autoplay gesture policy rejected resume');
      }
      this.state = 'running';
    }

    async close() {
      this.state = 'closed';
    }

    createBuffer(_ch: number, len: number) {
      return { getChannelData: () => new Float32Array(len) };
    }

    createGain() {
      return { gain: makeParam(), connect: () => {}, disconnect: () => {} };
    }

    createOscillator() {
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
      return {
        type: 'bandpass',
        frequency: makeParam(),
        Q: makeParam(),
        connect: () => {},
        disconnect: () => {},
      };
    }

    createBufferSource() {
      return {
        buffer: null,
        loop: false,
        connect: () => {},
        disconnect: () => {},
        start: () => {},
        stop: () => {},
      };
    }
  }

  return {
    MockAudioContext,
    getCtorCalls: () => ctorCalls,
    getResumeCalls: () => resumeCalls,
  };
}

describe('Wave 19A T=0 Eager Bundle & ModulePreload Hygiene', () => {
  it('1. excludes ProjectDocsDrawer, secondary timegrapher/cert/magnet labs, and modals from modulePreload', () => {
    const sampleDeps = [
      'assets/index-AAA.js',
      'assets/react-BBB.js',
      'assets/three-stage-CCC.js',
      'assets/project-docs-DDD.js',
      'assets/workbench-deep-EEE.js',
      'assets/workbench-labs-FFF.js',
      'assets/modals-qr-GGG.js',
      'assets/magnet-loupe-lab-HHH.js',
    ];

    const filtered = filterEagerModulePreloadDeps(sampleDeps);
    expect(filtered).toEqual([
      'assets/index-AAA.js',
      'assets/react-BBB.js',
      'assets/three-stage-CCC.js',
    ]);
    expect(filtered.length).toBeLessThanOrEqual(MAX_EAGER_T0_CHUNKS);
    expect(MAX_EAGER_T0_CHUNKS).toBe(4);
    expect(NON_HERO_PRELOAD_EXCLUDES.length).toBeGreaterThanOrEqual(5);

    expect(shouldPreloadDependency('assets/project-docs-123.js')).toBe(false);
    expect(shouldPreloadDependency('assets/workbench-deep-123.js')).toBe(false);
    expect(shouldPreloadDependency('assets/workbench-labs-123.js')).toBe(false);
    expect(shouldPreloadDependency('assets/modals-qr-123.js')).toBe(false);
    expect(shouldPreloadDependency('assets/magnet-loupe-lab-123.js')).toBe(false);
    expect(shouldPreloadDependency('assets/three-stage-123.js')).toBe(true);
  });

  it('2. wires filterEagerModulePreloadDeps and lazy lab/docs/magnet chunk splitting in vite.config.ts', () => {
    const viteSrc = fs.readFileSync(path.join(ROOT_DIR, 'vite.config.ts'), 'utf8');
    expect(viteSrc).toContain('filterEagerModulePreloadDeps');
    expect(viteSrc).toContain('project-docs');
    expect(viteSrc).toContain('magnet-loupe-lab');
    expect(viteSrc).toContain('workbench-deep');
    expect(viteSrc).toContain('workbench-labs');
    expect(viteSrc).toContain('modals-qr');
    expect(viteSrc).toContain('/src/scene/magnetLab3D');
    expect(viteSrc).toContain('/src/engines/timegrapherEngine');
  });

  it('3. enforces zero backdrop-filter/backdrop-blur and zero UI emojis across stage & tour modules', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const filesToCheck = [
      'src/App.tsx',
      'src/index.css',
      'src/engines/horologyTourEngine.ts',
      'src/engines/escapementSynth.ts',
      'src/scene/WatchmakerStageWorkbench.tsx',
      'src/scene/TourbillonStage3D.tsx',
    ];
    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
      expect(content).not.toMatch(/backdrop-blur|backdrop-filter/);
      expect(emojiRegex.test(content)).toBe(false);
    }
  });
});

describe('Wave 19C 4-Stop Guided Cinematic Horology Camera Tour Kinematics', () => {
  it('4. defines the exact 4 haute-horlogerie stops with EN/VI labels and zero UI emojis', () => {
    expect(HOROLOGY_TOUR_STOPS.map((s) => s.id)).toEqual([
      'watchmaker-bench',
      'tourbillon-macro',
      'sapphire-caseback',
      'horlogerie-salon',
    ]);

    expect(HOROLOGY_TOUR_STOPS[0].labelEn).toBe('Geneva Master Watchmaker Bench');
    expect(HOROLOGY_TOUR_STOPS[1].labelEn).toBe('Flying Tourbillon Cage Macro');
    expect(HOROLOGY_TOUR_STOPS[2].labelEn).toBe('Sapphire Caseback Exhibition');
    expect(HOROLOGY_TOUR_STOPS[3].labelEn).toBe('Full Haute Horlogerie Salon');

    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    for (const stop of HOROLOGY_TOUR_STOPS) {
      expect(getHorologyTourStopLabel(stop, 'en').length).toBeGreaterThan(5);
      expect(getHorologyTourStopLabel(stop, 'vi').length).toBeGreaterThan(5);
      expect(getHorologyTourStopShortLabel(stop, 'en').length).toBeGreaterThan(3);
      expect(getHorologyTourStopShortLabel(stop, 'vi').length).toBeGreaterThan(3);
      expect(getHorologyTourStopSubtitle(stop, 'en').length).toBeGreaterThan(10);
      expect(getHorologyTourStopSubtitle(stop, 'vi').length).toBeGreaterThan(10);
      expect(emojiRegex.test(JSON.stringify(stop))).toBe(false);
    }
  });

  it('5. toggles, starts, jumps, and stops tour state deterministically', () => {
    let state = createInitialHorologyTourState();
    expect(state.active).toBe(false);
    expect(state.stopIndex).toBe(0);

    state = toggleHorologyTour(state);
    expect(state.active).toBe(true);
    expect(state.stopIndex).toBe(0);
    expect(state.segmentMode).toBe('dwelling');

    state = jumpToHorologyTourStop(state, 2);
    expect(state.active).toBe(true);
    expect(state.fromStopIndex).toBe(0);
    expect(state.stopIndex).toBe(2);
    expect(state.segmentMode).toBe('gliding');

    state = stopHorologyTour(state);
    expect(state.active).toBe(false);

    state = startHorologyTour(state, 3);
    expect(state.active).toBe(true);
    expect(state.stopIndex).toBe(3);
  });

  it('6. advances smoothly across all 4 stops (dwell -> glide -> dwell) and increments completedLoops on wrap', () => {
    let state = startHorologyTour(createInitialHorologyTourState(), 0);
    const seenStops = new Set<number>([state.stopIndex]);

    // Step in 0.2s increments for 32 seconds (> full 4-stop cycle)
    for (let i = 0; i < 160; i += 1) {
      state = advanceHorologyTour(state, 0.2);
      seenStops.add(state.stopIndex);
    }

    expect(seenStops.size).toBe(4);
    expect(state.completedLoops).toBeGreaterThanOrEqual(1);

    // Clamps invalid/negative dt safely and stays idle when stopped
    const stopped = stopHorologyTour(state);
    expect(advanceHorologyTour(stopped, 0.2)).toBe(stopped);
    expect(advanceHorologyTour(state, -1)).toBe(state);
    expect(advanceHorologyTour(state, Number.NaN)).toBe(state);
  });

  it('7. preserves C2 smootherStep monotonicity and orbital clearance arc (never clips watch case on caseback glide)', () => {
    expect(smootherStep01(-0.5)).toBe(0);
    expect(smootherStep01(0)).toBe(0);
    expect(smootherStep01(0.5)).toBeCloseTo(0.5, 5);
    expect(smootherStep01(1)).toBe(1);
    expect(smootherStep01(2)).toBe(1);

    let prevS = 0;
    for (let i = 1; i <= 20; i += 1) {
      const s = smootherStep01(i / 20);
      expect(s).toBeGreaterThanOrEqual(prevS);
      prevS = s;
    }

    // Verify front (Stop 2, +Z) -> caseback (Stop 3, -Z) orbital clearance arc NEVER enters watch case radius (< 2.5)
    const casebackStop = getHorologyTourStop(2);
    for (let i = 0; i <= 40; i += 1) {
      const glidingState = createInitialHorologyTourState({
        active: true,
        fromStopIndex: 1,
        stopIndex: 2,
        segmentMode: 'gliding',
        segmentElapsedSec: (i / 40) * casebackStop.glideSec,
      });
      const sample = sampleHorologyTourCamera(glidingState, true);
      const radiusFromWatchOrigin = Math.hypot(sample.pos[0], sample.pos[1], sample.pos[2]);
      expect(radiusFromWatchOrigin).toBeGreaterThan(2.6);
    }

    // Verify Stop 3 activates showRearCaseback & hideActor while Stop 4 restores them
    const atCaseback = sampleHorologyTourCamera(
      createInitialHorologyTourState({ active: true, stopIndex: 2, segmentMode: 'dwelling' }),
      true,
    );
    expect(atCaseback.showRearCaseback).toBe(true);
    expect(atCaseback.hideActor).toBe(true);

    const atSalon = sampleHorologyTourCamera(
      createInitialHorologyTourState({ active: true, stopIndex: 3, segmentMode: 'dwelling' }),
      true,
    );
    expect(atSalon.showRearCaseback).toBe(false);
    expect(atSalon.hideActor).toBe(false);
    expect(atSalon.pos).toEqual([...HOROLOGY_TOUR_STOPS[3].pos]);

    // Zero-allocation sampler matches tuple sampler exactly
    const outPos = { x: 0, y: 0, z: 0 };
    const outLook = { x: 0, y: 0, z: 0 };
    const meta = sampleHorologyTourCameraInto(
      createInitialHorologyTourState({ active: true, stopIndex: 3, segmentMode: 'dwelling' }),
      outPos,
      outLook,
      true,
    );
    expect([outPos.x, outPos.y, outPos.z]).toEqual(atSalon.pos);
    expect([outLook.x, outLook.y, outLook.z]).toEqual(atSalon.look);
    expect(meta.hideActor).toBe(false);
  });
});

describe('Wave 19C 4Hz Mechanical Escapement Web Audio Opt-In Silence & Auto-Silence Guards', () => {
  it('8. stays opt-in muted by default with 0 AudioContext allocation before user gesture', () => {
    const mock = createMockAudioContextClass();
    const origCtx = (globalThis as Record<string, unknown>).AudioContext;
    (globalThis as Record<string, unknown>).AudioContext = mock.MockAudioContext;

    try {
      const synth = new EscapementSynth();
      expect(synth.isRunning()).toBe(false);
      expect(synth.hasAllocatedAudioGraph()).toBe(false);
      synth.playCrownClick();
      synth.playPusherClick();
      expect(mock.getCtorCalls()).toBe(0);
      synth.dispose();
    } finally {
      (globalThis as Record<string, unknown>).AudioContext = origCtx;
    }
  });

  it('9. auto-silences immediately on tvt:pause-bg-webgl (Docs/modal open) and document.hidden', async () => {
    const mock = createMockAudioContextClass();
    const origCtx = (globalThis as Record<string, unknown>).AudioContext;
    const origWin = (globalThis as Record<string, unknown>).window;
    const origDoc = (globalThis as Record<string, unknown>).document;

    const winListeners = new Map<string, Set<(e: Event) => void>>();
    const docListeners = new Map<string, Set<() => void>>();
    let hiddenFlag = false;

    const fakeWindow = {
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis),
      addEventListener: (type: string, fn: (e: Event) => void) => {
        const set = winListeners.get(type) ?? new Set();
        set.add(fn);
        winListeners.set(type, set);
      },
      removeEventListener: (type: string, fn: (e: Event) => void) => {
        winListeners.get(type)?.delete(fn);
      },
      dispatchPause: (paused: boolean) => {
        const evt = { detail: { paused } } as unknown as Event;
        winListeners.get('tvt:pause-bg-webgl')?.forEach((fn) => fn(evt));
      },
    };

    const fakeDocument = {
      get hidden() {
        return hiddenFlag;
      },
      addEventListener: (type: string, fn: () => void) => {
        const set = docListeners.get(type) ?? new Set();
        set.add(fn);
        docListeners.set(type, set);
      },
      removeEventListener: (type: string, fn: () => void) => {
        docListeners.get(type)?.delete(fn);
      },
      dispatchVisibility: () => {
        docListeners.get('visibilitychange')?.forEach((fn) => fn());
      },
    };

    (globalThis as Record<string, unknown>).AudioContext = mock.MockAudioContext;
    (globalThis as Record<string, unknown>).window = fakeWindow;
    (globalThis as Record<string, unknown>).document = fakeDocument;

    try {
      const synth = new EscapementSynth();
      const events: boolean[] = [];
      const unsub = synth.subscribe((running) => events.push(running));

      // Gesture unlock turns Sound: ON
      expect(await synth.toggleFromGesture()).toBe(true);
      expect(synth.isRunning()).toBe(true);
      expect(events).toEqual([true]);

      // Docs drawer / modal dispatches tvt:pause-bg-webgl { paused: true } -> auto-silences!
      fakeWindow.dispatchPause(true);
      expect(synth.isRunning()).toBe(false);
      expect(events).toEqual([true, false]);

      // Re-unlock on gesture -> ON again
      expect(await synth.unlockFromGesture()).toBe(true);
      expect(synth.isRunning()).toBe(true);

      // Tab hidden -> visibilitychange auto-silences!
      hiddenFlag = true;
      fakeDocument.dispatchVisibility();
      expect(synth.isRunning()).toBe(false);
      expect(events).toEqual([true, false, true, false]);

      // While document is hidden, unlock refuses to start sound
      expect(await synth.unlockFromGesture()).toBe(false);
      expect(synth.isRunning()).toBe(false);

      // Re-open visibility & test explicit silenceForOverlay()
      hiddenFlag = false;
      expect(await synth.unlockFromGesture()).toBe(true);
      expect(synth.isRunning()).toBe(true);
      synth.silenceForOverlay();
      expect(synth.isRunning()).toBe(false);

      unsub();
      synth.dispose();
      // Listeners removed cleanly on dispose
      expect(winListeners.get('tvt:pause-bg-webgl')?.size ?? 0).toBe(0);
      expect(docListeners.get('visibilitychange')?.size ?? 0).toBe(0);
    } finally {
      (globalThis as Record<string, unknown>).AudioContext = origCtx;
      (globalThis as Record<string, unknown>).window = origWin;
      (globalThis as Record<string, unknown>).document = origDoc;
    }
  });

  it('10. falls back silently when AudioContext constructor throws or resume() rejects', async () => {
    const origCtx = (globalThis as Record<string, unknown>).AudioContext;

    try {
      const throwingMock = createMockAudioContextClass({ throwOnCtor: true });
      (globalThis as Record<string, unknown>).AudioContext = throwingMock.MockAudioContext;
      const synthA = new EscapementSynth();
      expect(await synthA.unlockFromGesture()).toBe(false);
      expect(synthA.isRunning()).toBe(false);
      synthA.dispose();

      const rejectingMock = createMockAudioContextClass({ rejectResume: true });
      (globalThis as Record<string, unknown>).AudioContext = rejectingMock.MockAudioContext;
      const synthB = new EscapementSynth();
      expect(await synthB.toggleFromGesture()).toBe(false);
      expect(synthB.isRunning()).toBe(false);
      expect(rejectingMock.getResumeCalls()).toBe(1);
      synthB.dispose();
    } finally {
      (globalThis as Record<string, unknown>).AudioContext = origCtx;
    }
  });
});
