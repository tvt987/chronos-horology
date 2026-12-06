import type { Language } from '../types/horology';

export type AtelierPhaseId =
  | 'loupe-inspect'
  | 'regulate-beat'
  | 'gauss-shield'
  | 'geneva-seal';

export type WatchmakerToolMode = 'poised' | 'regulating' | 'standby' | 'signoff';

export type AtelierPulseMode = 'loupe-focus' | 'beat-sync' | 'gauss-shield' | 'geneva-seal';

export interface WatchmakerActorPose {
  torsoLeanX: number;
  torsoYawY: number;
  headPitchX: number;
  headYawY: number;
  loupeFlipRad: number;
  rightArmReach: number;
  rightHandHoverBias: number;
  leftArmConsole: number;
  benchLampIntensity: number;
  beatRingStrength: number;
  gaussRingStrength: number;
  sealHaloStrength: number;
}

export interface AtelierPhaseSpec {
  id: AtelierPhaseId;
  stepIndex: number;
  labelEn: string;
  labelVi: string;
  statusBadgeEn: string;
  statusBadgeVi: string;
  summaryEn: string;
  summaryVi: string;
  rateDisplayText: string;
  witschiHeadline: string;
  witschiSubline: string;
  accentHex: string;
  toolMode: WatchmakerToolMode;
  pulseMode: AtelierPulseMode;
  pose: WatchmakerActorPose;
}

export interface AtelierActivityDirectorState {
  activePhase: AtelierPhaseId;
  autoCycle: boolean;
  phaseElapsedSec: number;
  phaseDurationSec: number;
  cycleCount: number;
}

export const ATELIER_PHASE_ORDER: readonly AtelierPhaseId[] = [
  'loupe-inspect',
  'regulate-beat',
  'gauss-shield',
  'geneva-seal',
] as const;

export const DEFAULT_PHASE_DURATION_SEC = 8.5;

export const ATELIER_PHASE_SPECS: Readonly<Record<AtelierPhaseId, AtelierPhaseSpec>> = {
  'loupe-inspect': {
    id: 'loupe-inspect',
    stepIndex: 1,
    labelEn: 'Loupe Inspect',
    labelVi: 'Soi K\u00ednh L\u00fap',
    statusBadgeEn: '10x Ocular Inspection',
    statusBadgeVi: 'Soi C\u1ea7u Tourbillon 10x',
    summaryEn: 'Ma\u00eetre Horloger inspects escapement endshake and ruby pallet lift through 10x brass loupe.',
    summaryVi: 'Ngh\u1ec7 nh\u00e2n Geneva soi c\u1ea7u Tourbillon v\u00e0 ng\u1ef1a h\u1ed3ng ng\u1ecdc qua k\u00ednh l\u00fap \u0111\u1ed3ng 10x.',
    rateDisplayText: '+0.8 s/d',
    witschiHeadline: 'LOUPE 10x AUDIT',
    witschiSubline: '+0.8 s/d  298 deg  0.1ms',
    accentHex: '#d8b263',
    toolMode: 'poised',
    pulseMode: 'loupe-focus',
    pose: {
      torsoLeanX: 0.22,
      torsoYawY: 0.10,
      headPitchX: 0.14,
      headYawY: 0.14,
      loupeFlipRad: 0.0,
      rightArmReach: 0.36,
      rightHandHoverBias: 0.25,
      leftArmConsole: 0.50,
      benchLampIntensity: 1.0,
      beatRingStrength: 0.45,
      gaussRingStrength: 0.08,
      sealHaloStrength: 0.0,
    },
  },
  'regulate-beat': {
    id: 'regulate-beat',
    stepIndex: 2,
    labelEn: 'Regulate Beat',
    labelVi: 'Ch\u1ec9nh Nh\u1ecbp C\u00e2n B\u1eb1ng',
    statusBadgeEn: 'Balance Poise +0.2 s/d',
    statusBadgeVi: 'C\u00e2n B\u1eb1ng +0.2 s/ng\u00e0y',
    summaryEn: 'Precision brass micro-driver and ruby tweezers fine-tune balance inertia screws to +0.2 s/day.',
    summaryVi: 'Tua v\u00edt \u0111\u1ed3ng si\u00eau nh\u1ecf v\u00e0 nh\u00edp \u0111\u1ea7u ruby tinh ch\u1ec9nh c\u1ea7u c\u00e2n b\u1eb1ng \u0111\u1ea1t +0.2 s/ng\u00e0y.',
    rateDisplayText: '+0.2 s/d',
    witschiHeadline: 'COSC REGULATED',
    witschiSubline: '+0.2 s/d  306 deg  0.0ms',
    accentHex: '#34d399',
    toolMode: 'regulating',
    pulseMode: 'beat-sync',
    pose: {
      torsoLeanX: 0.27,
      torsoYawY: 0.16,
      headPitchX: 0.18,
      headYawY: 0.18,
      loupeFlipRad: 0.04,
      rightArmReach: 1.0,
      rightHandHoverBias: 1.0,
      leftArmConsole: 0.88,
      benchLampIntensity: 1.24,
      beatRingStrength: 1.0,
      gaussRingStrength: 0.05,
      sealHaloStrength: 0.0,
    },
  },
  'gauss-shield': {
    id: 'gauss-shield',
    stepIndex: 3,
    labelEn: 'Gauss Shield',
    labelVi: 'Th\u1eed Kh\u00e1ng T\u1eeb',
    statusBadgeEn: '15,000 G Flux Shield',
    statusBadgeVi: 'Kh\u00e1ng T\u1eeb 15,000 G',
    summaryEn: 'Sapphire diamagnetic flux rings pulse around the Silicon Spiromax hairspring under Witschi monitoring.',
    summaryVi: 'V\u00f2ng t\u1eeb tr\u01b0\u1eddng sapphire ki\u1ec3m \u0111\u1ecbnh d\u00e2y t\u00f3c Silicon Spiromax tr\u00ean m\u00e1y \u0111o Witschi.',
    rateDisplayText: '+0.3 s/d',
    witschiHeadline: '15,000 G IMMUNE',
    witschiSubline: '+0.3 s/d  Si-SPIROMAX',
    accentHex: '#38bdf8',
    toolMode: 'standby',
    pulseMode: 'gauss-shield',
    pose: {
      torsoLeanX: 0.06,
      torsoYawY: -0.16,
      headPitchX: 0.10,
      headYawY: -0.22,
      loupeFlipRad: -0.78,
      rightArmReach: 0.16,
      rightHandHoverBias: 0.10,
      leftArmConsole: 1.0,
      benchLampIntensity: 0.84,
      beatRingStrength: 0.25,
      gaussRingStrength: 1.0,
      sealHaloStrength: 0.0,
    },
  },
  'geneva-seal': {
    id: 'geneva-seal',
    stepIndex: 4,
    labelEn: 'Geneva Seal',
    labelVi: 'Ch\u1ee9ng Nh\u1eadn Poin\u00e7on',
    statusBadgeEn: 'Poin\u00e7on de Gen\u00e8ve',
    statusBadgeVi: 'Chu\u1ea9n Poin\u00e7on Gen\u00e8ve',
    summaryEn: 'Warm champagne verification halo illuminates the calibre as Ma\u00eetre Horloger signs off certification.',
    summaryVi: 'V\u00f2ng h\u00e0o quang v\u00e0ng champagne chi\u1ebfu s\u00e1ng b\u1ed9 m\u00e1y khi ngh\u1ec7 nh\u00e2n k\u00fd x\u00e1c nh\u1eadn Poin\u00e7on.',
    rateDisplayText: '+0.1 s/d',
    witschiHeadline: 'GENEVA SEAL PASS',
    witschiSubline: '+0.1 s/d  CERTIFIED',
    accentHex: '#f0cc7e',
    toolMode: 'signoff',
    pulseMode: 'geneva-seal',
    pose: {
      torsoLeanX: -0.04,
      torsoYawY: 0.02,
      headPitchX: -0.03,
      headYawY: 0.04,
      loupeFlipRad: -1.38,
      rightArmReach: 0.64,
      rightHandHoverBias: 0.55,
      leftArmConsole: 0.34,
      benchLampIntensity: 1.38,
      beatRingStrength: 0.30,
      gaussRingStrength: 0.0,
      sealHaloStrength: 1.0,
    },
  },
};

export function createInitialAtelierDirectorState(
  overrides: Partial<AtelierActivityDirectorState> = {},
): AtelierActivityDirectorState {
  const duration =
    typeof overrides.phaseDurationSec === 'number' && Number.isFinite(overrides.phaseDurationSec)
      ? Math.max(2.0, overrides.phaseDurationSec)
      : DEFAULT_PHASE_DURATION_SEC;

  return {
    activePhase: overrides.activePhase ?? 'loupe-inspect',
    autoCycle: overrides.autoCycle ?? true,
    phaseElapsedSec: Math.max(0, overrides.phaseElapsedSec ?? 0),
    phaseDurationSec: duration,
    cycleCount: Math.max(0, overrides.cycleCount ?? 0),
  };
}

export function getAtelierPhaseSpec(phaseId: AtelierPhaseId): AtelierPhaseSpec {
  return ATELIER_PHASE_SPECS[phaseId];
}

export function getNextAtelierPhase(phaseId: AtelierPhaseId): AtelierPhaseId {
  const idx = ATELIER_PHASE_ORDER.indexOf(phaseId);
  if (idx < 0) return ATELIER_PHASE_ORDER[0];
  return ATELIER_PHASE_ORDER[(idx + 1) % ATELIER_PHASE_ORDER.length];
}

export function getPrevAtelierPhase(phaseId: AtelierPhaseId): AtelierPhaseId {
  const idx = ATELIER_PHASE_ORDER.indexOf(phaseId);
  if (idx < 0) return ATELIER_PHASE_ORDER[0];
  return ATELIER_PHASE_ORDER[(idx - 1 + ATELIER_PHASE_ORDER.length) % ATELIER_PHASE_ORDER.length];
}

export function selectAtelierPhase(
  state: AtelierActivityDirectorState,
  phaseId: AtelierPhaseId,
  options: { preserveAutoCycle?: boolean } = {},
): AtelierActivityDirectorState {
  return {
    ...state,
    activePhase: phaseId,
    autoCycle: options.preserveAutoCycle ? state.autoCycle : false,
    phaseElapsedSec: 0,
  };
}

export function toggleAtelierAutoCycle(
  state: AtelierActivityDirectorState,
): AtelierActivityDirectorState {
  return {
    ...state,
    autoCycle: !state.autoCycle,
    phaseElapsedSec: !state.autoCycle ? 0 : state.phaseElapsedSec,
  };
}

export function advanceAtelierDirector(
  state: AtelierActivityDirectorState,
  dtSec: number,
): AtelierActivityDirectorState {
  if (!state.autoCycle) return state;
  const safeDt = Number.isFinite(dtSec) ? Math.max(0, Math.min(0.25, dtSec)) : 0;
  if (safeDt <= 0) return state;

  const nextElapsed = state.phaseElapsedSec + safeDt;
  if (nextElapsed + 1e-9 < state.phaseDurationSec) {
    return {
      ...state,
      phaseElapsedSec: nextElapsed,
    };
  }

  const nextPhase = getNextAtelierPhase(state.activePhase);
  const wrapped = nextPhase === ATELIER_PHASE_ORDER[0];
  return {
    ...state,
    activePhase: nextPhase,
    phaseElapsedSec: Math.max(0, nextElapsed - state.phaseDurationSec),
    cycleCount: wrapped ? state.cycleCount + 1 : state.cycleCount,
  };
}

export function interpolateWatchmakerPoseInto(
  out: WatchmakerActorPose,
  current: WatchmakerActorPose,
  target: WatchmakerActorPose,
  alpha: number,
): WatchmakerActorPose {
  const t = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 0;
  out.torsoLeanX = current.torsoLeanX + (target.torsoLeanX - current.torsoLeanX) * t;
  out.torsoYawY = current.torsoYawY + (target.torsoYawY - current.torsoYawY) * t;
  out.headPitchX = current.headPitchX + (target.headPitchX - current.headPitchX) * t;
  out.headYawY = current.headYawY + (target.headYawY - current.headYawY) * t;
  out.loupeFlipRad = current.loupeFlipRad + (target.loupeFlipRad - current.loupeFlipRad) * t;
  out.rightArmReach = current.rightArmReach + (target.rightArmReach - current.rightArmReach) * t;
  out.rightHandHoverBias =
    current.rightHandHoverBias + (target.rightHandHoverBias - current.rightHandHoverBias) * t;
  out.leftArmConsole = current.leftArmConsole + (target.leftArmConsole - current.leftArmConsole) * t;
  out.benchLampIntensity =
    current.benchLampIntensity + (target.benchLampIntensity - current.benchLampIntensity) * t;
  out.beatRingStrength =
    current.beatRingStrength + (target.beatRingStrength - current.beatRingStrength) * t;
  out.gaussRingStrength =
    current.gaussRingStrength + (target.gaussRingStrength - current.gaussRingStrength) * t;
  out.sealHaloStrength =
    current.sealHaloStrength + (target.sealHaloStrength - current.sealHaloStrength) * t;
  return out;
}

export function interpolateWatchmakerPose(
  current: WatchmakerActorPose,
  target: WatchmakerActorPose,
  alpha: number,
): WatchmakerActorPose {
  return interpolateWatchmakerPoseInto(
    { ...current },
    current,
    target,
    alpha,
  );
}

export function getAtelierPhaseLabel(phaseId: AtelierPhaseId, language: Language): string {
  const spec = getAtelierPhaseSpec(phaseId);
  return language === 'vi' ? spec.labelVi : spec.labelEn;
}

export function getAtelierPhaseBadge(phaseId: AtelierPhaseId, language: Language): string {
  const spec = getAtelierPhaseSpec(phaseId);
  return language === 'vi' ? spec.statusBadgeVi : spec.statusBadgeEn;
}
