import type { ChronographLap } from '../types/horology';
import { clamp, computeTachymeterSpeed, formatChronoTime } from './horologyEngine';

export const BENCH_PHYSICS = {
  crownWindHoursPerTurn: 3.5,
  defaultMaxReserveHours: 72,
  minRunningAmplitudeDeg: 180,
  maxAmplitudeDeg: 315,
  nominalTorqueNmm: 8.8,
  magnetDistanceMinCm: 0.5,
  magnetDistanceMaxCm: 15.0,
  magnetPeakGauss: 15000,
  magnetDipoleOffsetCm: 1.4,
  nivaroxThresholdGauss: 800,
  siliconBeatErrorMs: 0.05,
  nivaroxPeakBeatErrorMs: 2.8,
  loupeMagnification: 2.6,
} as const;

export type FlybackChronoStatus = 'IDLE' | 'RUNNING' | 'STOPPED';
export type BenchHairspringMaterial = 'nivarox-steel' | 'silicon-spiromax';
export type BenchTraceMode =
  | 'EMERALD_COSC'
  | 'AMBER_LOW_RESERVE'
  | 'CRIMSON_MAGNETIZED'
  | 'HALTED';

export interface BenchMainspringState {
  powerReserveHours: number;
  maxReserveHours: number;
  reserveRatio: number;
  reservePct: number;
  isRunning: boolean;
  torqueRatio: number;
  torqueNmm: number;
  balanceAmplitudeDeg: number;
  mainspringCoilTightness: number;
  isochronismRateDriftSecPerDay: number;
}

export interface FlybackChronoState {
  status: FlybackChronoStatus;
  accumulatedMs: number;
  startedAtMs: number | null;
  elapsedMs: number;
  laps: ChronographLap[];
  flybackCount: number;
}

export interface FlybackChronoDisplay {
  status: FlybackChronoStatus;
  elapsedMs: number;
  tenthSecondDigit: number;
  sweepSecondsRad: number;
  steppedTenthSecondsRad: number;
  subdial30MinRad: number;
  formattedTenth: string;
  formattedCentis: string;
}

export interface MagneticStressTelemetry {
  magnetActive: boolean;
  distanceCm: number;
  fluxGauss: number;
  hairspringMaterial: BenchHairspringMaterial;
  isMagnetized: boolean;
  severityRatio: number;
  rateShiftSecPerDay: number;
  beatErrorMs: number;
  amplitudeLossDeg: number;
  spasmIntensity: number;
  statusLabel: string;
}

export interface BenchTimegrapherInput {
  powerReserveHours: number;
  maxReserveHours?: number;
  gravityTiltDeg: number;
  magnetActive: boolean;
  magnetDistanceCm: number;
  hairspringMaterial: BenchHairspringMaterial;
  frequencyHz?: number;
  baseRateSecPerDay?: number;
}

export interface BenchTimegrapherTelemetry {
  frequencyHz: number;
  frequencyVph: number;
  powerReserveHours: number;
  maxReserveHours: number;
  gravityTiltDeg: number;
  fluxGauss: number;
  hairspringMaterial: BenchHairspringMaterial;
  rateSecPerDay: number;
  amplitudeDeg: number;
  beatErrorMs: number;
  spasmIntensity: number;
  isMagnetized: boolean;
  coscPass: boolean;
  traceMode: BenchTraceMode;
  statusBadge: string;
}

export interface BenchWitschiTraceSample {
  index: number;
  xNorm: number;
  tickYNorm: number;
  tockYNorm: number;
  doubleBeatEchoYNorm: number | null;
  scatterMagnitude: number;
}

export interface LoupeSampleRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

function roundTo(val: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

/**
 * Adds mechanical crown winding energy (+3.5h per turn by default), clamped to [0, maxReserveHours].
 */
export function windCrownTurns(
  currentReserveHours: number,
  turns = 1,
  maxReserveHours: number = BENCH_PHYSICS.defaultMaxReserveHours,
): number {
  const safeMax = Math.max(1, maxReserveHours);
  const safeTurns = Math.max(0, turns);
  const added = safeTurns * BENCH_PHYSICS.crownWindHoursPerTurn;
  return roundTo(clamp(currentReserveHours + added, 0, safeMax), 1);
}

/**
 * Discharges mainspring power reserve smoothly over real elapsed seconds scaled by Time Warp.
 */
export function dischargeBenchReserve(
  currentReserveHours: number,
  elapsedRealSec: number,
  timeWarp = 1,
  maxReserveHours: number = BENCH_PHYSICS.defaultMaxReserveHours,
): number {
  const safeMax = Math.max(1, maxReserveHours);
  const consumedHours = (Math.max(0, elapsedRealSec) * Math.max(0, timeWarp)) / 3600;
  return roundTo(clamp(currentReserveHours - consumedHours, 0, safeMax), 3);
}

/**
 * Computes realistic Nivaflex mainspring torque decay, barrel coil tightness,
 * and balance wheel amplitude across the 180 deg - 315 deg running envelope.
 */
export function computeBenchMainspringState(
  powerReserveHours: number,
  maxReserveHours: number = BENCH_PHYSICS.defaultMaxReserveHours,
): BenchMainspringState {
  const safeMax = Math.max(1, maxReserveHours);
  const clampedHours = clamp(powerReserveHours, 0, safeMax);
  const reserveRatio = clampedHours / safeMax;
  const isRunning = clampedHours > 0.05;

  let torqueRatio = 0;
  if (isRunning) {
    if (reserveRatio >= 0.92) {
      const t = (reserveRatio - 0.92) / 0.08;
      torqueRatio = 0.985 + 0.04 * t;
    } else if (reserveRatio >= 0.18) {
      const t = (reserveRatio - 0.18) / 0.74;
      torqueRatio = 0.85 + 0.135 * Math.pow(t, 0.72);
    } else {
      const t = reserveRatio / 0.18;
      torqueRatio = 0.28 + 0.57 * Math.pow(t, 0.65);
    }
  }

  let balanceAmplitudeDeg = 0;
  if (isRunning) {
    const normTorque = clamp((torqueRatio - 0.28) / (1.025 - 0.28), 0, 1);
    balanceAmplitudeDeg = roundTo(
      BENCH_PHYSICS.minRunningAmplitudeDeg +
        normTorque *
          (BENCH_PHYSICS.maxAmplitudeDeg - BENCH_PHYSICS.minRunningAmplitudeDeg),
      1,
    );
  }

  const torqueNmm = roundTo(BENCH_PHYSICS.nominalTorqueNmm * torqueRatio, 2);
  const mainspringCoilTightness = roundTo(0.22 + 0.78 * Math.pow(reserveRatio, 0.78), 3);

  let isochronismRateDriftSecPerDay = 0;
  if (!isRunning) {
    isochronismRateDriftSecPerDay = -18.0;
  } else {
    const lowAmpDrag =
      balanceAmplitudeDeg < 225 ? -((225 - balanceAmplitudeDeg) * 0.085) : 0;
    const overbankSurge = reserveRatio > 0.94 ? (reserveRatio - 0.94) * 7.5 : 0;
    const plateauSlope = (reserveRatio - 0.6) * 0.85;
    isochronismRateDriftSecPerDay = roundTo(
      plateauSlope + overbankSurge + lowAmpDrag,
      2,
    );
  }

  return {
    powerReserveHours: roundTo(clampedHours, 1),
    maxReserveHours: safeMax,
    reserveRatio: roundTo(reserveRatio, 4),
    reservePct: roundTo(reserveRatio * 100, 1),
    isRunning,
    torqueRatio: roundTo(torqueRatio, 4),
    torqueNmm,
    balanceAmplitudeDeg,
    mainspringCoilTightness,
    isochronismRateDriftSecPerDay,
  };
}

/**
 * Creates a clean IDLE Flyback Chronograph state.
 */
export function createInitialFlybackChronoState(): FlybackChronoState {
  return {
    status: 'IDLE',
    accumulatedMs: 0,
    startedAtMs: null,
    elapsedMs: 0,
    laps: [],
    flybackCount: 0,
  };
}

function resolveNowElapsed(state: FlybackChronoState, nowMs: number): number {
  if (state.status === 'RUNNING' && state.startedAtMs !== null) {
    return Math.max(0, state.accumulatedMs + Math.max(0, nowMs - state.startedAtMs));
  }
  return Math.max(0, state.accumulatedMs);
}

/**
 * 2H Pusher: toggles Flyback Chronograph between IDLE -> RUNNING -> STOPPED -> RUNNING.
 */
export function pressStartStopPusher(
  state: FlybackChronoState,
  nowMs: number,
): FlybackChronoState {
  if (state.status === 'RUNNING') {
    const captured = resolveNowElapsed(state, nowMs);
    return {
      ...state,
      status: 'STOPPED',
      accumulatedMs: captured,
      startedAtMs: null,
      elapsedMs: captured,
    };
  }
  return {
    ...state,
    status: 'RUNNING',
    startedAtMs: nowMs,
    elapsedMs: state.accumulatedMs,
  };
}

/**
 * 4H Pusher (Authentic Geneva Flyback / Retour-en-Vol):
 * - While RUNNING: records current interval into lap memory (if >= 50ms), snaps hands to 00:00.0,
 *   and instantaneously restarts timing from 0 without stopping.
 * - While STOPPED: resets hands cleanly to 00:00.0 and returns to IDLE.
 */
export function pressFlybackResetPusher(
  state: FlybackChronoState,
  nowMs: number,
): FlybackChronoState {
  if (state.status === 'RUNNING') {
    const captured = resolveNowElapsed(state, nowMs);
    let nextLaps = state.laps;
    if (captured >= 50) {
      const nextNum = state.laps.length > 0 ? state.laps[0].lapNumber + 1 : 1;
      const flybackLap: ChronographLap = {
        lapNumber: nextNum,
        cumulativeMs: Math.round(captured),
        splitMs: Math.round(captured),
        tachymeterKmh: computeTachymeterSpeed(captured),
      };
      nextLaps = [flybackLap, ...state.laps].slice(0, 24);
    }
    return {
      status: 'RUNNING',
      accumulatedMs: 0,
      startedAtMs: nowMs,
      elapsedMs: 0,
      laps: nextLaps,
      flybackCount: state.flybackCount + 1,
    };
  }

  if (state.status === 'STOPPED') {
    return {
      status: 'IDLE',
      accumulatedMs: 0,
      startedAtMs: null,
      elapsedMs: 0,
      laps: [],
      flybackCount: state.flybackCount + 1,
    };
  }

  return state;
}

/**
 * Captures a split-lap reading into lap memory while preserving running/stopped chronograph state.
 */
export function captureFlybackLapSplit(
  state: FlybackChronoState,
  nowMs: number,
): FlybackChronoState {
  const current = resolveNowElapsed(state, nowMs);
  if (current <= 0 && state.status === 'IDLE') return state;

  const safeTotal = Math.max(10, Math.round(current));
  const previousTotal = state.laps.length > 0 ? state.laps[0].cumulativeMs : 0;
  const splitMs = Math.max(0, safeTotal - previousTotal);
  const nextLap: ChronographLap = {
    lapNumber: state.laps.length > 0 ? state.laps[0].lapNumber + 1 : 1,
    cumulativeMs: safeTotal,
    splitMs,
    tachymeterKmh: computeTachymeterSpeed(splitMs > 0 ? splitMs : safeTotal),
  };

  return {
    ...state,
    elapsedMs: current,
    laps: [nextLap, ...state.laps].slice(0, 24),
  };
}

/**
 * Evaluates live Flyback Chronograph hand angles (1/10s precision sweep + 30-min subdial) and formatted readout.
 */
export function evaluateFlybackChronoDisplay(
  state: FlybackChronoState,
  nowMs: number,
): FlybackChronoDisplay {
  const elapsedMs = resolveNowElapsed(state, nowMs);
  const totalSec = elapsedMs / 1000;
  const tenthSecondDigit = Math.floor((elapsedMs % 1000) / 100);
  const steppedSec = Math.floor(elapsedMs / 100) / 10;

  const sweepSecondsRad = -((totalSec % 60) / 60) * Math.PI * 2;
  const steppedTenthSecondsRad = -((steppedSec % 60) / 60) * Math.PI * 2;
  const subdial30MinRad = -((totalSec % 1800) / 1800) * Math.PI * 2;

  const mins = Math.floor(elapsedMs / 60000);
  const secs = Math.floor((elapsedMs % 60000) / 1000);
  const formattedTenth = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenthSecondDigit}`;

  return {
    status: state.status,
    elapsedMs,
    tenthSecondDigit,
    sweepSecondsRad,
    steppedTenthSecondsRad,
    subdial30MinRad,
    formattedTenth,
    formattedCentis: formatChronoTime(elapsedMs),
  };
}

/**
 * Computes magnetic flux density B(r) in Gauss using inverse-cube dipole falloff:
 * B(r) = 15,000 G * ((r_min + r0) / (r + r0))^3
 * Peak 15,000 G at 0.5 cm, crossing 800 G threshold near ~3.6 cm, falling to ~23 G at 15 cm.
 */
export function computeDipoleFluxGauss(
  distanceCm: number,
  magnetActive = true,
): number {
  if (!magnetActive) return 0;
  const clampedDist = clamp(
    distanceCm,
    BENCH_PHYSICS.magnetDistanceMinCm,
    BENCH_PHYSICS.magnetDistanceMaxCm,
  );
  const ratio =
    (BENCH_PHYSICS.magnetDistanceMinCm + BENCH_PHYSICS.magnetDipoleOffsetCm) /
    (clampedDist + BENCH_PHYSICS.magnetDipoleOffsetCm);
  return Math.round(BENCH_PHYSICS.magnetPeakGauss * ratio * ratio * ratio);
}

/**
 * Computes magnetic perturbation physics on Nivarox Steel vs diamagnetic Silicon Spiromax (Si).
 * - Nivarox Steel (B > 800 G): coil-sticking beat chaos (+18 to +62 s/d, beat error up to 2.8 ms).
 * - Silicon Spiromax (Si): diamagnetic immunity up to 15,000 G (+0.2 to +0.4 s/d, 0.05 ms beat error).
 */
export function computeMagneticStressTelemetry(params: {
  distanceCm: number;
  magnetActive: boolean;
  hairspringMaterial: BenchHairspringMaterial;
}): MagneticStressTelemetry {
  const clampedDist = roundTo(
    clamp(
      params.distanceCm,
      BENCH_PHYSICS.magnetDistanceMinCm,
      BENCH_PHYSICS.magnetDistanceMaxCm,
    ),
    2,
  );
  const fluxGauss = computeDipoleFluxGauss(clampedDist, params.magnetActive);

  if (params.hairspringMaterial === 'silicon-spiromax') {
    const fluxFrac = fluxGauss / BENCH_PHYSICS.magnetPeakGauss;
    const rateShift =
      fluxGauss > 0 ? roundTo(0.2 + 0.2 * fluxFrac, 2) : 0;
    const amplitudeLossDeg = fluxGauss > 0 ? roundTo(1.4 * fluxFrac, 1) : 0;

    return {
      magnetActive: params.magnetActive,
      distanceCm: clampedDist,
      fluxGauss,
      hairspringMaterial: 'silicon-spiromax',
      isMagnetized: false,
      severityRatio: 0,
      rateShiftSecPerDay: rateShift,
      beatErrorMs: BENCH_PHYSICS.siliconBeatErrorMs,
      amplitudeLossDeg,
      spasmIntensity: 0,
      statusLabel:
        fluxGauss >= 800 ? 'METAS 15,000G IMMUNE' : 'DIAMAGNETIC SI-14',
    };
  }

  // Ferromagnetic Nivarox Steel hairspring
  if (fluxGauss > BENCH_PHYSICS.nivaroxThresholdGauss) {
    const severityRatio = clamp(
      Math.log(fluxGauss / BENCH_PHYSICS.nivaroxThresholdGauss) /
        Math.log(
          BENCH_PHYSICS.magnetPeakGauss / BENCH_PHYSICS.nivaroxThresholdGauss,
        ),
      0,
      1,
    );
    const rateShiftSecPerDay = roundTo(18.0 + 44.0 * severityRatio, 2);
    const beatErrorMs = roundTo(1.15 + 1.65 * severityRatio, 2);
    const amplitudeLossDeg = roundTo(24.0 + 68.0 * severityRatio, 1);
    const spasmIntensity = roundTo(0.38 + 0.62 * severityRatio, 3);

    return {
      magnetActive: params.magnetActive,
      distanceCm: clampedDist,
      fluxGauss,
      hairspringMaterial: 'nivarox-steel',
      isMagnetized: true,
      severityRatio: roundTo(severityRatio, 3),
      rateShiftSecPerDay,
      beatErrorMs,
      amplitudeLossDeg,
      spasmIntensity,
      statusLabel: 'MAGNETIZED > 800 G',
    };
  }

  if (fluxGauss > 0) {
    const mild = fluxGauss / BENCH_PHYSICS.nivaroxThresholdGauss;
    return {
      magnetActive: params.magnetActive,
      distanceCm: clampedDist,
      fluxGauss,
      hairspringMaterial: 'nivarox-steel',
      isMagnetized: false,
      severityRatio: roundTo(mild * 0.15, 3),
      rateShiftSecPerDay: roundTo(mild * 3.1, 2),
      beatErrorMs: roundTo(0.08 + mild * 0.24, 2),
      amplitudeLossDeg: roundTo(mild * 8.5, 1),
      spasmIntensity: roundTo(mild * 0.12, 3),
      statusLabel: 'SUB-THRESHOLD (<800 G)',
    };
  }

  return {
    magnetActive: params.magnetActive,
    distanceCm: clampedDist,
    fluxGauss: 0,
    hairspringMaterial: 'nivarox-steel',
    isMagnetized: false,
    severityRatio: 0,
    rateShiftSecPerDay: 0,
    beatErrorMs: 0.08,
    amplitudeLossDeg: 0,
    spasmIntensity: 0,
    statusLabel: 'NOMINAL 0 G',
  };
}

/**
 * Evaluates live Witschi Acoustic Timegrapher bench telemetry coupled directly to:
 * mainspring power reserve, 3D gravity tilt angle, magnet distance, and hairspring alloy.
 */
export function computeBenchTimegrapherTelemetry(
  input: BenchTimegrapherInput,
): BenchTimegrapherTelemetry {
  const frequencyHz = input.frequencyHz && input.frequencyHz >= 4.5 ? 5.0 : 4.0;
  const frequencyVph = Math.round(frequencyHz * 7200);
  const maxReserveHours = input.maxReserveHours ?? BENCH_PHYSICS.defaultMaxReserveHours;
  const baseRate = input.baseRateSecPerDay ?? 0.35;

  const mainspring = computeBenchMainspringState(
    input.powerReserveHours,
    maxReserveHours,
  );
  const magnetic = computeMagneticStressTelemetry({
    distanceCm: input.magnetDistanceCm,
    magnetActive: input.magnetActive,
    hairspringMaterial: input.hairspringMaterial,
  });

  const tiltDeg = roundTo(clamp(Math.abs(input.gravityTiltDeg), 0, 90), 1);
  const tiltRatio = tiltDeg / 90;
  // Flying tourbillon averages out most vertical poise error
  const gravityRateShift = roundTo(tiltRatio * 0.32, 2);
  const gravityAmpLoss = roundTo(tiltRatio * 8.5, 1);

  const amplitudeDeg = mainspring.isRunning
    ? roundTo(
        clamp(
          mainspring.balanceAmplitudeDeg -
            gravityAmpLoss -
            magnetic.amplitudeLossDeg,
          95,
          BENCH_PHYSICS.maxAmplitudeDeg,
        ),
        1,
      )
    : 0;

  const isSiliconActive =
    input.hairspringMaterial === 'silicon-spiromax' && input.magnetActive;

  // On Silicon Spiromax under live magnetic test, keep headline rate rock-steady (+0.2..+0.4 s/d range near nominal)
  const rawRate = isSiliconActive
    ? magnetic.rateShiftSecPerDay +
      (mainspring.isRunning ? Math.min(0, mainspring.isochronismRateDriftSecPerDay) : -18)
    : baseRate +
      mainspring.isochronismRateDriftSecPerDay +
      gravityRateShift +
      magnetic.rateShiftSecPerDay;

  const rateSecPerDay = roundTo(rawRate, 2);

  const lowReserveBeatPenalty =
    mainspring.isRunning && mainspring.reserveRatio < 0.14 ? 0.14 : 0;
  const beatErrorMs =
    input.hairspringMaterial === 'silicon-spiromax'
      ? BENCH_PHYSICS.siliconBeatErrorMs
      : roundTo(
          clamp(
            magnetic.beatErrorMs + lowReserveBeatPenalty,
            0,
            BENCH_PHYSICS.nivaroxPeakBeatErrorMs,
          ),
          2,
        );

  const coscPass =
    mainspring.isRunning &&
    !magnetic.isMagnetized &&
    rateSecPerDay >= -4.0 &&
    rateSecPerDay <= 6.0 &&
    amplitudeDeg >= 220 &&
    beatErrorMs <= 0.6;

  let traceMode: BenchTraceMode = 'EMERALD_COSC';
  let statusBadge =
    input.hairspringMaterial === 'silicon-spiromax' && magnetic.fluxGauss >= 800
      ? 'COSC IMMUNE (SI-14)'
      : 'COSC CHRONOMETER';

  if (!mainspring.isRunning) {
    traceMode = 'HALTED';
    statusBadge = 'MAINSPRING EXHAUSTED';
  } else if (magnetic.isMagnetized) {
    traceMode = 'CRIMSON_MAGNETIZED';
    statusBadge = 'MAGNETIZED ALARM';
  } else if (!coscPass) {
    traceMode = 'AMBER_LOW_RESERVE';
    statusBadge = 'LOW RESERVE DRIFT';
  }

  return {
    frequencyHz,
    frequencyVph,
    powerReserveHours: mainspring.powerReserveHours,
    maxReserveHours: mainspring.maxReserveHours,
    gravityTiltDeg: tiltDeg,
    fluxGauss: magnetic.fluxGauss,
    hairspringMaterial: input.hairspringMaterial,
    rateSecPerDay,
    amplitudeDeg,
    beatErrorMs,
    spasmIntensity: mainspring.isRunning ? magnetic.spasmIntensity : 0,
    isMagnetized: magnetic.isMagnetized,
    coscPass,
    traceMode,
    statusBadge,
  };
}

/**
 * Generates deterministic live Witschi dual tick/tock scatter dots in normalized canvas space [0..1].
 * - EMERALD_COSC: razor-straight merged dual line.
 * - CRIMSON_MAGNETIZED: steep upward drift + wide beat split + erratic double-beat scatter dots.
 */
export function generateBenchWitschiTrace(
  telemetry: BenchTimegrapherTelemetry,
  sampleCount = 56,
  phaseSec = 0,
): BenchWitschiTraceSample[] {
  const count = Math.max(8, Math.round(sampleCount));
  const samples: BenchWitschiTraceSample[] = [];

  if (telemetry.traceMode === 'HALTED') {
    for (let i = 0; i < count; i += 1) {
      samples.push({
        index: i,
        xNorm: i / (count - 1),
        tickYNorm: 0.5,
        tockYNorm: 0.5,
        doubleBeatEchoYNorm: null,
        scatterMagnitude: 0,
      });
    }
    return samples;
  }

  const rateSlopeNorm = clamp(telemetry.rateSecPerDay / 58, -0.36, 0.36);
  const halfSepNorm = clamp(
    (telemetry.beatErrorMs / BENCH_PHYSICS.nivaroxPeakBeatErrorMs) * 0.22,
    0.004,
    0.22,
  );
  const scatterScale = telemetry.isMagnetized
    ? 0.045 + telemetry.spasmIntensity * 0.14
    : telemetry.traceMode === 'AMBER_LOW_RESERVE'
      ? 0.014
      : 0.004;

  for (let i = 0; i < count; i += 1) {
    const xNorm = i / (count - 1);
    const centeredX = xNorm - 0.5;

    const hashA = Math.sin(i * 1.91 + phaseSec * telemetry.frequencyHz * 3.1);
    const hashB = Math.cos(i * 4.37 - phaseSec * 7.3);
    const hashC = Math.sin(i * 9.13 + phaseSec * 13.7);
    const scatter = (hashA * 0.45 + hashB * 0.35 + hashC * 0.2) * scatterScale;

    const baseCenter = 0.5 - centeredX * rateSlopeNorm;
    const tickYNorm = clamp(baseCenter - halfSepNorm + scatter, 0.06, 0.94);
    const tockYNorm = clamp(
      baseCenter + halfSepNorm - scatter * 0.85,
      0.06,
      0.94,
    );

    const doubleBeatEchoYNorm =
      telemetry.isMagnetized && i % 3 === 0
        ? clamp(baseCenter + hashC * (0.14 + telemetry.spasmIntensity * 0.18), 0.06, 0.94)
        : null;

    samples.push({
      index: i,
      xNorm,
      tickYNorm,
      tockYNorm,
      doubleBeatEchoYNorm,
      scatterMagnitude: roundTo(Math.abs(scatter), 4),
    });
  }

  return samples;
}

/**
 * Pure geometric helper computing the exact clamped WebGL source pixel rectangle for the 10x Optical Loupe.
 */
export function computeLoupeSampleRect(params: {
  centerXCss: number;
  centerYCss: number;
  stageWidthCss: number;
  stageHeightCss: number;
  canvasWidthPx: number;
  canvasHeightPx: number;
  loupeDiameterCss: number;
  magnification?: number;
}): LoupeSampleRect {
  const mag = Math.max(1.1, params.magnification ?? BENCH_PHYSICS.loupeMagnification);
  const safeStageW = Math.max(1, params.stageWidthCss);
  const safeStageH = Math.max(1, params.stageHeightCss);
  const safeCanvasW = Math.max(1, params.canvasWidthPx);
  const safeCanvasH = Math.max(1, params.canvasHeightPx);

  const scaleX = safeCanvasW / safeStageW;
  const scaleY = safeCanvasH / safeStageH;

  const sw = clamp((params.loupeDiameterCss / mag) * scaleX, 8, safeCanvasW);
  const sh = clamp((params.loupeDiameterCss / mag) * scaleY, 8, safeCanvasH);

  const centerXCanvas = clamp(params.centerXCss, 0, safeStageW) * scaleX;
  const centerYCanvas = clamp(params.centerYCss, 0, safeStageH) * scaleY;

  const sx = clamp(centerXCanvas - sw / 2, 0, Math.max(0, safeCanvasW - sw));
  const sy = clamp(centerYCanvas - sh / 2, 0, Math.max(0, safeCanvasH - sh));

  return { sx, sy, sw, sh };
}
