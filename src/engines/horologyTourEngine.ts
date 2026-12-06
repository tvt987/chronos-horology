import type { AtelierPhaseId } from './atelierActivityDirector';
import type { CameraPresetId, Language } from '../types/horology';

export type HorologyTourStopId =
  | 'watchmaker-bench'
  | 'tourbillon-macro'
  | 'sapphire-caseback'
  | 'horlogerie-salon';

export interface HorologyTourStopSpec {
  id: HorologyTourStopId;
  index: number;
  stepNumber: number;
  labelEn: string;
  labelVi: string;
  shortLabelEn: string;
  shortLabelVi: string;
  subtitleEn: string;
  subtitleVi: string;
  pos: readonly [number, number, number];
  look: readonly [number, number, number];
  dwellSec: number;
  glideSec: number;
  atelierPhase: AtelierPhaseId;
  cameraPresetSync: CameraPresetId;
  hideActor: boolean;
  showRearCaseback: boolean;
}

export type HorologyTourSegmentMode = 'gliding' | 'dwelling';

export interface HorologyTourState {
  active: boolean;
  stopIndex: number;
  fromStopIndex: number;
  segmentMode: HorologyTourSegmentMode;
  segmentElapsedSec: number;
  completedLoops: number;
}

export interface HorologyTourCameraSample {
  pos: [number, number, number];
  look: [number, number, number];
  blendAlpha: number;
  hideActor: boolean;
  showRearCaseback: boolean;
}

/**
 * Wave 19C 4-Stop Guided Cinematic Horology Camera Tour:
 * 1. Geneva Master Watchmaker Bench
 * 2. Flying Tourbillon Cage Macro
 * 3. Sapphire Caseback Exhibition
 * 4. Full Haute Horlogerie Salon
 */
export const HOROLOGY_TOUR_STOPS: readonly HorologyTourStopSpec[] = [
  {
    id: 'watchmaker-bench',
    index: 0,
    stepNumber: 1,
    labelEn: 'Geneva Master Watchmaker Bench',
    labelVi: 'B\u00e0n Ch\u1ebf T\u00e1c B\u1eadc Th\u1ea7y Geneva',
    shortLabelEn: '01 Bench',
    shortLabelVi: '01 B\u00e0n Ch\u1ebf T\u00e1c',
    subtitleEn:
      'Ma\u00eetre Horloger regulating the 4Hz balance bridge beside the live Witschi OLED console.',
    subtitleVi:
      'Ngh\u1ec7 nh\u00e2n Geneva tinh ch\u1ec9nh c\u1ea7u c\u00e2n b\u1eb1ng 4Hz b\u00ean m\u00e1y \u0111o Witschi tr\u1ef1c ti\u1ebfp.',
    pos: [1.55, 1.38, 10.6],
    look: [0.82, -0.22, -0.82],
    dwellSec: 4.6,
    glideSec: 1.4,
    atelierPhase: 'regulate-beat',
    cameraPresetSync: 'hero',
    hideActor: false,
    showRearCaseback: false,
  },
  {
    id: 'tourbillon-macro',
    index: 1,
    stepNumber: 2,
    labelEn: 'Flying Tourbillon Cage Macro',
    labelVi: 'C\u1eadn C\u1ea3nh L\u1ed3ng Flying Tourbillon',
    shortLabelEn: '02 Tourbillon',
    shortLabelVi: '02 Tourbillon',
    subtitleEn:
      '0.29g Grade-5 Titanium flying tourbillon cage rotating 360 deg/min on 42 synthetic rubies.',
    subtitleVi:
      'L\u1ed3ng Titanium C\u1ea5p 5 n\u1eb7ng 0.29g quay 360 \u0111\u1ed9/ph\u00fat v\u1edbi 42 ch\u00e2n k\u00ednh h\u1ed3ng ng\u1ecdc.',
    pos: [0.42, -0.74, 3.55],
    look: [0.0, -0.78, 0.06],
    dwellSec: 4.6,
    glideSec: 1.45,
    atelierPhase: 'loupe-inspect',
    cameraPresetSync: 'tourbillon',
    hideActor: false,
    showRearCaseback: false,
  },
  {
    id: 'sapphire-caseback',
    index: 2,
    stepNumber: 3,
    labelEn: 'Sapphire Caseback Exhibition',
    labelVi: '\u0110\u00e1y K\u00ednh Sapphire L\u1ed9 C\u01a1',
    shortLabelEn: '03 Caseback',
    shortLabelVi: '03 \u0110\u00e1y L\u1ed9 C\u01a1',
    subtitleEn:
      'Dual-AR exhibition sapphire caseback displaying bespoke laser engraving and allocation serial.',
    subtitleVi:
      '\u0110\u00e1y k\u00ednh sapphire ch\u1ed1ng l\u00f3a tr\u01b0ng b\u00e0y ch\u1eef kh\u1eafc laser v\u00e0 m\u00e3 \u0111\u1ecbnh danh \u0111\u1ed9c b\u1ea3n.',
    pos: [-0.78, 0.22, -8.28],
    look: [0.0, -0.02, -0.28],
    dwellSec: 4.8,
    glideSec: 1.75,
    atelierPhase: 'geneva-seal',
    cameraPresetSync: 'caseback',
    hideActor: true,
    showRearCaseback: true,
  },
  {
    id: 'horlogerie-salon',
    index: 3,
    stepNumber: 4,
    labelEn: 'Full Haute Horlogerie Salon',
    labelVi: 'To\u00e0n C\u1ea3nh Salon Haute Horlogerie',
    shortLabelEn: '04 Salon',
    shortLabelVi: '04 Salon',
    subtitleEn:
      'Panoramic Geneva atelier uniting walnut bench, emerald banker lamp, timepiece halo, and horologist.',
    subtitleVi:
      'To\u00e0n c\u1ea3nh x\u01b0\u1edfng Geneva g\u1ed3m b\u00e0n g\u1ed7 \u00f3c ch\u00f3, \u0111\u00e8n \u0111\u1ed3ng c\u1ed5, v\u00f2ng Poin\u00e7on v\u00e0 ngh\u1ec7 nh\u00e2n.',
    pos: [0.55, 2.28, 13.35],
    look: [0.32, -0.35, -1.0],
    dwellSec: 4.8,
    glideSec: 1.75,
    atelierPhase: 'geneva-seal',
    cameraPresetSync: 'hero',
    hideActor: false,
    showRearCaseback: false,
  },
] as const;

// Orbital clearance waypoint around +X bezel flank so front <-> caseback glides NEVER clip watch case
const ORBITAL_CLEARANCE_CTRL: readonly [number, number, number] = [7.6, 1.85, 0.0];

export function clampTourStopIndex(index: number): number {
  const n = HOROLOGY_TOUR_STOPS.length;
  if (!Number.isFinite(index)) return 0;
  return ((Math.trunc(index) % n) + n) % n;
}

export function getHorologyTourStop(index: number): HorologyTourStopSpec {
  return HOROLOGY_TOUR_STOPS[clampTourStopIndex(index)];
}

/** C2-continuous quintic smoothstep for cinema camera acceleration/deceleration. */
export function smootherStep01(rawT: number): number {
  if (!Number.isFinite(rawT) || rawT <= 0) return 0;
  if (rawT >= 1) return 1;
  return rawT * rawT * rawT * (rawT * (rawT * 6 - 15) + 10);
}

export function createInitialHorologyTourState(
  overrides: Partial<HorologyTourState> = {},
): HorologyTourState {
  const stopIndex = clampTourStopIndex(overrides.stopIndex ?? 0);
  const fromStopIndex = clampTourStopIndex(overrides.fromStopIndex ?? stopIndex);
  return {
    active: overrides.active ?? false,
    stopIndex,
    fromStopIndex,
    segmentMode: overrides.segmentMode ?? 'dwelling',
    segmentElapsedSec: Math.max(0, Number.isFinite(overrides.segmentElapsedSec) ? (overrides.segmentElapsedSec ?? 0) : 0),
    completedLoops: Math.max(0, Math.trunc(overrides.completedLoops ?? 0)),
  };
}

export function startHorologyTour(
  state: HorologyTourState,
  initialStopIndex = 0,
): HorologyTourState {
  const target = clampTourStopIndex(initialStopIndex);
  return {
    ...state,
    active: true,
    stopIndex: target,
    fromStopIndex: target,
    segmentMode: 'dwelling',
    segmentElapsedSec: 0,
  };
}

export function stopHorologyTour(state: HorologyTourState): HorologyTourState {
  if (!state.active) return state;
  return {
    ...state,
    active: false,
  };
}

export function toggleHorologyTour(state: HorologyTourState): HorologyTourState {
  if (state.active) {
    return stopHorologyTour(state);
  }
  return startHorologyTour(state, 0);
}

export function jumpToHorologyTourStop(
  state: HorologyTourState,
  targetStopIndex: number,
): HorologyTourState {
  const nextIdx = clampTourStopIndex(targetStopIndex);
  if (!state.active) {
    return startHorologyTour(state, nextIdx);
  }
  if (nextIdx === state.stopIndex) {
    return {
      ...state,
      fromStopIndex: nextIdx,
      segmentMode: 'dwelling',
      segmentElapsedSec: 0,
    };
  }
  return {
    ...state,
    active: true,
    fromStopIndex: state.stopIndex,
    stopIndex: nextIdx,
    segmentMode: 'gliding',
    segmentElapsedSec: 0,
  };
}

export function advanceHorologyTour(
  state: HorologyTourState,
  dtSec: number,
): HorologyTourState {
  if (!state.active) return state;
  const safeDt = Number.isFinite(dtSec) ? Math.max(0, Math.min(0.25, dtSec)) : 0;
  if (safeDt <= 0) return state;

  const stop = getHorologyTourStop(state.stopIndex);
  const nextElapsed = state.segmentElapsedSec + safeDt;

  if (state.segmentMode === 'gliding') {
    if (nextElapsed + 1e-9 < stop.glideSec) {
      return {
        ...state,
        segmentElapsedSec: nextElapsed,
      };
    }
    return {
      ...state,
      fromStopIndex: state.stopIndex,
      segmentMode: 'dwelling',
      segmentElapsedSec: Math.max(0, nextElapsed - stop.glideSec),
    };
  }

  // Dwelling mode
  if (nextElapsed + 1e-9 < stop.dwellSec) {
    return {
      ...state,
      segmentElapsedSec: nextElapsed,
    };
  }

  const nextStopIndex = (state.stopIndex + 1) % HOROLOGY_TOUR_STOPS.length;
  const wrapped = nextStopIndex === 0;
  return {
    active: true,
    fromStopIndex: state.stopIndex,
    stopIndex: nextStopIndex,
    segmentMode: 'gliding',
    segmentElapsedSec: Math.max(0, nextElapsed - stop.dwellSec),
    completedLoops: wrapped ? state.completedLoops + 1 : state.completedLoops,
  };
}

/**
 * Zero-allocation camera sampler writing position & lookAt into pre-allocated tuples/vectors.
 * Uses quadratic Bezier orbital clearance arc when crossing between front dial (+Z) and
 * sapphire exhibition caseback (-Z) so the camera NEVER clips through the 3D watch case.
 */
export function sampleHorologyTourCameraInto(
  state: HorologyTourState,
  outPos: { x: number; y: number; z: number },
  outLook: { x: number; y: number; z: number },
  reducedMotion = false,
): { blendAlpha: number; hideActor: boolean; showRearCaseback: boolean } {
  const toStop = getHorologyTourStop(state.stopIndex);
  const fromStop = getHorologyTourStop(state.fromStopIndex);

  if (state.segmentMode === 'dwelling' || state.fromStopIndex === state.stopIndex) {
    const dwellWave =
      reducedMotion || !state.active
        ? 0
        : Math.sin((state.segmentElapsedSec / Math.max(1, toStop.dwellSec)) * Math.PI * 2);
    const driftScale = toStop.id === 'tourbillon-macro' ? 0.08 : 0.24;
    outPos.x = toStop.pos[0] + dwellWave * driftScale;
    outPos.y = toStop.pos[1] + Math.sin(dwellWave * 0.8) * (driftScale * 0.22);
    outPos.z = toStop.pos[2];

    outLook.x = toStop.look[0];
    outLook.y = toStop.look[1];
    outLook.z = toStop.look[2];

    return {
      blendAlpha: 1,
      hideActor: toStop.hideActor,
      showRearCaseback: toStop.showRearCaseback,
    };
  }

  const rawT = stopGlideRatio(state.segmentElapsedSec, toStop.glideSec);
  const s = smootherStep01(rawT);
  const inv = 1 - s;

  const crossesPlane = fromStop.pos[2] * toStop.pos[2] < 0;
  if (crossesPlane) {
    const w0 = inv * inv;
    const w1 = 2 * inv * s;
    const w2 = s * s;
    outPos.x = w0 * fromStop.pos[0] + w1 * ORBITAL_CLEARANCE_CTRL[0] + w2 * toStop.pos[0];
    outPos.y = w0 * fromStop.pos[1] + w1 * ORBITAL_CLEARANCE_CTRL[1] + w2 * toStop.pos[1];
    outPos.z = w0 * fromStop.pos[2] + w1 * ORBITAL_CLEARANCE_CTRL[2] + w2 * toStop.pos[2];
  } else {
    outPos.x = fromStop.pos[0] + (toStop.pos[0] - fromStop.pos[0]) * s;
    outPos.y = fromStop.pos[1] + (toStop.pos[1] - fromStop.pos[1]) * s;
    outPos.z = fromStop.pos[2] + (toStop.pos[2] - fromStop.pos[2]) * s;
  }

  outLook.x = fromStop.look[0] + (toStop.look[0] - fromStop.look[0]) * s;
  outLook.y = fromStop.look[1] + (toStop.look[1] - fromStop.look[1]) * s;
  outLook.z = fromStop.look[2] + (toStop.look[2] - fromStop.look[2]) * s;

  const showRearCaseback =
    (toStop.showRearCaseback && s >= 0.42) || (fromStop.showRearCaseback && s <= 0.58);
  const hideActor =
    (toStop.hideActor && s >= 0.42) || (fromStop.hideActor && s <= 0.58);

  return {
    blendAlpha: s,
    hideActor,
    showRearCaseback,
  };
}

function stopGlideRatio(elapsedSec: number, glideSec: number): number {
  if (!Number.isFinite(elapsedSec) || !Number.isFinite(glideSec) || glideSec <= 0) return 1;
  return Math.max(0, Math.min(1, elapsedSec / glideSec));
}

export function sampleHorologyTourCamera(
  state: HorologyTourState,
  reducedMotion = false,
): HorologyTourCameraSample {
  const posObj = { x: 0, y: 0, z: 0 };
  const lookObj = { x: 0, y: 0, z: 0 };
  const meta = sampleHorologyTourCameraInto(state, posObj, lookObj, reducedMotion);
  return {
    pos: [posObj.x, posObj.y, posObj.z],
    look: [lookObj.x, lookObj.y, lookObj.z],
    blendAlpha: meta.blendAlpha,
    hideActor: meta.hideActor,
    showRearCaseback: meta.showRearCaseback,
  };
}

export function getHorologyTourStopLabel(stop: HorologyTourStopSpec, lang: Language): string {
  return lang === 'vi' ? stop.labelVi : stop.labelEn;
}

export function getHorologyTourStopShortLabel(stop: HorologyTourStopSpec, lang: Language): string {
  return lang === 'vi' ? stop.shortLabelVi : stop.shortLabelEn;
}

export function getHorologyTourStopSubtitle(stop: HorologyTourStopSpec, lang: Language): string {
  return lang === 'vi' ? stop.subtitleVi : stop.subtitleEn;
}
