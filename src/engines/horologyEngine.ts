import { getCalibreById } from '../data/horologyCatalog';
import type {
  BarrelTorquePoint,
  CalibreId,
  ChronographLap,
  CoscAuditReport,
  CoscPositionId,
  CoscPositionResult,
  MovementAngles,
  ThermalChamberC,
} from '../types/horology';

const TWO_PI = Math.PI * 2;

/**
 * Standard Swiss gear train ratios (wheel teeth / pinion leaves):
 * - Tourbillon / Fourth wheel: 1 rev / 60s
 * - Third wheel: 1 rev / 450s (ratio 7.5:1 reduction, counter-rotating)
 * - Center wheel (minute hand): 1 rev / 3600s (ratio 8:1 from third wheel)
 * - Hour wheel: 1 rev / 43200s (12:1 reduction)
 * - Mainspring barrel: 1 rev / 21600s (6 hours per full barrel revolution)
 * - Escape wheel (15 teeth): 4/15 rev/s at 4Hz (5/15 rev/s at 5Hz)
 */
export const GEAR_RATIOS = {
  tourbillonPeriodSec: 60,
  fourthWheelPeriodSec: 60,
  thirdWheelPeriodSec: 450,
  centerWheelPeriodSec: 3600,
  hourWheelPeriodSec: 43200,
  barrelPeriodSec: 21600,
  escapeWheelTeeth: 15,
} as const;

export const GEAR_DIRECTIONS = {
  tourbillon: '-Z',
  fourthWheel: '-Z',
  thirdWheel: '+Z',
  centerWheel: '-Z',
  hourWheel: '-Z',
  mainspringBarrel: '+Z',
} as const;

export interface TimeWarpedKinematicsSnapshot {
  calibreId: CalibreId;
  wallClockSec: number;
  timeWarp: 1 | 60 | 3600;
  effectiveGearSimSec: number;
  clampedBalanceFrequencyHz: number;
  clampedBalanceFrequencyVph: number;
  tourbillonCageRad: number;
  fourthWheelRad: number;
  thirdWheelRad: number;
  centerWheelRad: number;
  hourWheelUnwrappedRad: number;
  hourHandRad: number;
  minuteHandRad: number;
  mainspringBarrelRad: number;
  balanceWheelRad: number;
  hairspringScale: number;
  escapeWheelRad: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function roundHalfAway(val: number, decimals: number): number {
  if (val === 0 || !Number.isFinite(val)) return 0;
  const factor = 10 ** decimals;
  const sign = val < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(val) * factor + 1e-11)) / factor;
}

/**
 * Models realistic Nivaflex alloy mainspring torque curve as a function of remaining power reserve ratio (0..1).
 * High torque plateau from 100% down to ~18%, followed by steeper tail roll-off near exhaustion.
 */
export function computeTorqueRatio(reserveRatio: number): number {
  const r = clamp(reserveRatio, 0, 1);
  if (r <= 0.001) return 0;
  if (r >= 0.92) {
    // Slight initial overbank surge at full wind (1.00 -> 1.03)
    const t = (r - 0.92) / 0.08;
    return 0.985 + 0.045 * t;
  }
  if (r >= 0.18) {
    // Broad isochronous plateau (0.85 -> 0.985)
    const t = (r - 0.18) / 0.74;
    return 0.85 + 0.135 * Math.pow(t, 0.72);
  }
  // Tail roll-off below 18% reserve (0.0 -> 0.85)
  const t = r / 0.18;
  return 0.85 * Math.pow(t, 0.58);
}

/**
 * Computes balance wheel amplitude in degrees based on calibre nominal amplitude and mainspring torque ratio.
 */
export function computeBalanceAmplitudeDeg(
  calibreId: CalibreId,
  reserveRatio: number,
  orientation: 'horizontal' | 'vertical' = 'horizontal',
): number {
  const calibre = getCalibreById(calibreId);
  const torqueRatio = computeTorqueRatio(reserveRatio);
  if (torqueRatio <= 0.01) return 0;
  const verticalPenalty = orientation === 'vertical' ? (calibre.hasTourbillon ? 9 : 24) : 0;
  const amp = calibre.nominalAmplitudeDeg * (0.48 + 0.52 * torqueRatio) - verticalPenalty;
  return roundHalfAway(clamp(amp, 0, 325), 1);
}

/**
 * Computes instantaneous horological barrel torque telemetry across the entire calibre power reserve (0..maxHours).
 */
export function computeBarrelTorqueCurve(
  calibreId: CalibreId,
  samples = 25,
): BarrelTorquePoint[] {
  const calibre = getCalibreById(calibreId);
  const count = Math.max(2, Math.round(samples));
  const points: BarrelTorquePoint[] = [];

  for (let i = 0; i < count; i += 1) {
    const progress = i / (count - 1);
    const hoursElapsed = Number((progress * calibre.powerReserveHours).toFixed(1));
    const powerReserveHours = Number(
      Math.max(0, calibre.powerReserveHours - hoursElapsed).toFixed(1),
    );
    const reserveRatio = powerReserveHours / calibre.powerReserveHours;
    const torqueRatio = computeTorqueRatio(reserveRatio);
    const torqueNmm = Number((calibre.nominalTorqueNmm * torqueRatio).toFixed(2));
    const amplitudeDeg = computeBalanceAmplitudeDeg(calibreId, reserveRatio, 'horizontal');

    // Isochronism drift: ultra-flat in plateau, gains/loses sharply when amplitude drops below 225 deg
    const lowAmpDrift = amplitudeDeg < 225 ? -((225 - amplitudeDeg) * 0.085) : 0;
    const overbankDrift = reserveRatio > 0.94 ? (reserveRatio - 0.94) * 9.5 : 0;
    const plateauSlope = (reserveRatio - 0.55) * 1.1;
    const rateSecPerDay = Number(
      (calibre.baseRateSecPerDay + plateauSlope + overbankDrift + lowAmpDrift).toFixed(2),
    );

    points.push({
      hoursElapsed,
      powerReserveHours,
      powerReservePct: Number((reserveRatio * 100).toFixed(1)),
      torqueNmm,
      torqueRatio: Number(torqueRatio.toFixed(3)),
      amplitudeDeg,
      rateSecPerDay,
    });
  }

  return points;
}

/**
 * Adds winding energy to the mainspring barrel (e.g. +12h per manual crown wind), clamped to calibre max reserve.
 */
export function windMainspring(
  calibreId: CalibreId,
  currentReserveHours: number,
  addHours = 12,
): number {
  const calibre = getCalibreById(calibreId);
  return Number(
    clamp(currentReserveHours + Math.max(0, addHours), 0, calibre.powerReserveHours).toFixed(1),
  );
}

/**
 * Computes exact mathematically coupled 3D rotational angles (radians) for every moving horological element.
 */
export function computeMovementAngles(params: {
  calibreId: CalibreId;
  simTimeSec: number;
  chronoElapsedMs: number;
  powerReserveHours: number;
  realClockTimeSec?: number;
  windingBoostRad?: number;
}): MovementAngles {
  const calibre = getCalibreById(params.calibreId);
  const reserveRatio = clamp(params.powerReserveHours / calibre.powerReserveHours, 0, 1);
  const isRunning = reserveRatio > 0.005;
  const t = isRunning ? params.simTimeSec : 0;
  const clockSec = params.realClockTimeSec ?? t;
  const windingBoost = params.windingBoostRad ?? 0;

  // Balance wheel amplitude in radians (peak oscillation around +/- 280 deg = ~4.88 rad, scaled visually for clear 60fps legibility)
  const ampDeg = computeBalanceAmplitudeDeg(params.calibreId, reserveRatio, 'horizontal');
  const visualSwingRad = isRunning ? ((ampDeg / 300) * Math.PI * 0.58) : 0;

  // 4Hz (or 5Hz) sinusoidal oscillation
  const balancePhase = TWO_PI * calibre.frequencyHz * t;
  const balanceWheelRad = visualSwingRad * Math.sin(balancePhase);
  const hairspringScale = 1 + 0.055 * Math.sin(balancePhase);

  // Coupled gear train (alternating rotation signs for meshing gears)
  const tourbillonCageRad = -(t / GEAR_RATIOS.tourbillonPeriodSec) * TWO_PI;
  const fourthWheelRad = -(t / GEAR_RATIOS.fourthWheelPeriodSec) * TWO_PI;
  const thirdWheelRad = +(t / GEAR_RATIOS.thirdWheelPeriodSec) * TWO_PI;
  const centerWheelRad = -(t / GEAR_RATIOS.centerWheelPeriodSec) * TWO_PI;
  const mainspringBarrelRad = +(t / GEAR_RATIOS.barrelPeriodSec) * TWO_PI + windingBoost;

  // Escape wheel advances 1 tooth every full cycle (2 beats)
  const escapeWheelRad = -(t * (calibre.frequencyHz / GEAR_RATIOS.escapeWheelTeeth)) * TWO_PI;

  // Hands (clockwise = negative Z rotation in standard Three.js right-handed XY plane)
  const hourHandRad = -((clockSec % GEAR_RATIOS.hourWheelPeriodSec) / GEAR_RATIOS.hourWheelPeriodSec) * TWO_PI;
  const minuteHandRad = -((clockSec % GEAR_RATIOS.centerWheelPeriodSec) / GEAR_RATIOS.centerWheelPeriodSec) * TWO_PI;
  const smallSecondsRad = -((clockSec % 60) / 60) * TWO_PI;

  // Chronograph sweep hands
  const chronoSec = Math.max(0, params.chronoElapsedMs) / 1000;
  const chronoSecondsRad = -((chronoSec % 60) / 60) * TWO_PI;
  const chronoMinutesRad = -((chronoSec % 1800) / 1800) * TWO_PI;

  // Power reserve subdial needle sweeps from -120 deg (empty) to +120 deg (full)
  const powerReserveNeedleRad = (0.5 - reserveRatio) * ((Math.PI * 4) / 3);

  return {
    tourbillonCageRad,
    balanceWheelRad,
    hairspringScale,
    escapeWheelRad,
    fourthWheelRad,
    thirdWheelRad,
    centerWheelRad,
    mainspringBarrelRad,
    hourHandRad,
    minuteHandRad,
    smallSecondsRad,
    chronoSecondsRad,
    chronoMinutesRad,
    powerReserveNeedleRad,
  };
}

/**
 * Evaluates coupled gear-train kinematics under 1x / 60x / 3600x time-warp while
 * clamping the balance wheel, Breguet hairspring, and escape wheel strictly to
 * real wall-clock 4.0 Hz (28,800 vph) or 5.0 Hz (36,000 vph) to prevent aliasing.
 */
export function evaluateTimeWarpedKinematics(params: {
  calibreId: CalibreId;
  wallClockSec: number;
  timeWarp: 1 | 60 | 3600;
  powerReserveHours: number;
  chronoElapsedMs?: number;
  windingBoostRad?: number;
}): TimeWarpedKinematicsSnapshot {
  const calibre = getCalibreById(params.calibreId);
  const reserveRatio = clamp(params.powerReserveHours / calibre.powerReserveHours, 0, 1);
  const isRunning = reserveRatio > 0.005;
  const safeWallSec = Math.max(0, params.wallClockSec);
  const effectiveGearSimSec = isRunning ? safeWallSec * params.timeWarp : 0;

  const gearAngles = computeMovementAngles({
    calibreId: params.calibreId,
    simTimeSec: effectiveGearSimSec,
    chronoElapsedMs: params.chronoElapsedMs ?? 0,
    powerReserveHours: params.powerReserveHours,
    realClockTimeSec: effectiveGearSimSec,
    windingBoostRad: params.windingBoostRad ?? 0,
  });

  const oscAngles = computeMovementAngles({
    calibreId: params.calibreId,
    simTimeSec: safeWallSec,
    chronoElapsedMs: params.chronoElapsedMs ?? 0,
    powerReserveHours: params.powerReserveHours,
  });

  const hourWheelUnwrappedRad = -(effectiveGearSimSec / GEAR_RATIOS.hourWheelPeriodSec) * TWO_PI;

  return {
    calibreId: params.calibreId,
    wallClockSec: safeWallSec,
    timeWarp: params.timeWarp,
    effectiveGearSimSec,
    clampedBalanceFrequencyHz: isRunning ? calibre.frequencyHz : 0,
    clampedBalanceFrequencyVph: isRunning ? calibre.frequencyVph : 0,
    tourbillonCageRad: Number(gearAngles.tourbillonCageRad.toFixed(6)),
    fourthWheelRad: Number(gearAngles.fourthWheelRad.toFixed(6)),
    thirdWheelRad: Number(gearAngles.thirdWheelRad.toFixed(6)),
    centerWheelRad: Number(gearAngles.centerWheelRad.toFixed(6)),
    hourWheelUnwrappedRad: Number(hourWheelUnwrappedRad.toFixed(6)),
    hourHandRad: Number(gearAngles.hourHandRad.toFixed(6)),
    minuteHandRad: Number(gearAngles.minuteHandRad.toFixed(6)),
    mainspringBarrelRad: Number(gearAngles.mainspringBarrelRad.toFixed(6)),
    balanceWheelRad: Number(oscAngles.balanceWheelRad.toFixed(6)),
    hairspringScale: Number(oscAngles.hairspringScale.toFixed(6)),
    escapeWheelRad: Number(oscAngles.escapeWheelRad.toFixed(6)),
  };
}

const COSC_POSITIONS: Array<{
  id: CoscPositionId;
  labelEn: string;
  labelVi: string;
  orientation: 'horizontal' | 'vertical';
  poiseOffset: number;
}> = [
  { id: 'DU', labelEn: 'Dial Up (DU)', labelVi: 'Mặt Ngửa (DU)', orientation: 'horizontal', poiseOffset: 0.2 },
  { id: 'DD', labelEn: 'Dial Down (DD)', labelVi: 'Mặt Úp (DD)', orientation: 'horizontal', poiseOffset: -0.15 },
  { id: 'CD', labelEn: 'Crown Down (9H)', labelVi: 'Núm Dưới (9H)', orientation: 'vertical', poiseOffset: 0.55 },
  { id: 'CL', labelEn: 'Crown Left (6H)', labelVi: 'Núm Trái (6H)', orientation: 'vertical', poiseOffset: -0.45 },
  { id: 'CU', labelEn: 'Crown Up (3H)', labelVi: 'Núm Trên (3H)', orientation: 'vertical', poiseOffset: 0.35 },
  { id: 'CR', labelEn: 'Crown Right (12H)', labelVi: 'Núm Phải (12H)', orientation: 'vertical', poiseOffset: -0.3 },
];

/**
 * Full ISO 3159 COSC 6-Position Chronometer Accuracy Audit.
 * Evaluates gravitational poise across 6 positions, thermal drift (8/23/38°C),
 * mainspring torque isochronism, amplitude, and beat error.
 */
export function computeCoscAudit(
  calibreId: CalibreId,
  powerReserveHours: number,
  temperatureC: ThermalChamberC = 23,
): CoscAuditReport {
  const calibre = getCalibreById(calibreId);
  const clampedReserve = clamp(powerReserveHours, 0, calibre.powerReserveHours);
  const reserveRatio = clampedReserve / calibre.powerReserveHours;

  // Thermal drift relative to 23°C atelier calibration (Nivarox/silicon hairspring coefficient ~0.045 s/day/°C)
  const thermalCoeff = calibre.id === 'rattrapante' ? 0.032 : 0.048;
  const thermalDelta = (temperatureC - 23) * thermalCoeff;

  // Tourbillon continuously averages out vertical poise errors by ~72%
  const poiseScale = calibre.hasTourbillon ? 0.45 : 1.5;

  // Isochronism offset from power reserve
  const horizontalAmp = computeBalanceAmplitudeDeg(calibreId, reserveRatio, 'horizontal');
  const lowTorqueShift =
    reserveRatio <= 0.005
      ? -18.0
      : horizontalAmp < 230
        ? -((230 - horizontalAmp) * 0.09)
        : (reserveRatio - 0.6) * 0.85;

  const positions: CoscPositionResult[] = COSC_POSITIONS.map((pos) => {
    const amp = computeBalanceAmplitudeDeg(calibreId, reserveRatio, pos.orientation);
    const rate = roundHalfAway(
      calibre.baseRateSecPerDay +
        pos.poiseOffset * poiseScale +
        thermalDelta +
        lowTorqueShift,
      2,
    );
    const beatErr = roundHalfAway(
      calibre.baseBeatErrorMs +
        (pos.orientation === 'vertical' ? 0.04 : 0) +
        (reserveRatio < 0.15 ? 0.14 : 0),
      2,
    );
    const withinTolerance = rate >= -4.0 && rate <= 6.0 && amp >= 220;
    return {
      id: pos.id,
      labelEn: pos.labelEn,
      labelVi: pos.labelVi,
      orientation: pos.orientation,
      rateSecPerDay: rate,
      amplitudeDeg: amp,
      beatErrorMs: beatErr,
      withinTolerance,
    };
  });

  const rates = positions.map((p) => p.rateSecPerDay);
  const meanDailyRate = roundHalfAway(
    rates.reduce((sum, r) => sum + r, 0) / rates.length,
    2,
  );

  const absDeviations = rates.map((r) => Math.abs(r - meanDailyRate));
  const meanVariation = roundHalfAway(
    absDeviations.reduce((sum, d) => sum + d, 0) / absDeviations.length,
    2,
  );
  const greatestVariation = roundHalfAway(Math.max(...rates) - Math.min(...rates), 2);

  const horizMean =
    positions
      .filter((p) => p.orientation === 'horizontal')
      .reduce((s, p) => s + p.rateSecPerDay, 0) / 2;
  const vertMean =
    positions
      .filter((p) => p.orientation === 'vertical')
      .reduce((s, p) => s + p.rateSecPerDay, 0) / 4;
  const verticalHorizontalDiff = roundHalfAway(vertMean - horizMean, 2);

  const averageAmplitudeDeg = roundHalfAway(
    positions.reduce((s, p) => s + p.amplitudeDeg, 0) / positions.length,
    1,
  );
  const beatErrorMs = roundHalfAway(
    Math.max(...positions.map((p) => p.beatErrorMs)),
    2,
  );

  // ISO 3159 COSC Mechanical Wristwatch Criteria
  const checks = {
    meanRatePass: meanDailyRate >= -4.0 && meanDailyRate <= 6.0,
    meanVariationPass: meanVariation <= 2.0,
    greatestVariationPass: greatestVariation <= 5.0,
    vhDiffPass: verticalHorizontalDiff >= -6.0 && verticalHorizontalDiff <= 8.0,
    thermalPass: Math.abs(thermalCoeff) <= 0.6,
  };

  const coscCertified =
    averageAmplitudeDeg >= 220 &&
    checks.meanRatePass &&
    checks.meanVariationPass &&
    checks.greatestVariationPass &&
    checks.vhDiffPass &&
    checks.thermalPass;

  return {
    calibreCode: calibre.code,
    temperatureC,
    powerReserveHours: Number(clampedReserve.toFixed(1)),
    powerReservePct: Number((reserveRatio * 100).toFixed(1)),
    positions,
    meanDailyRate,
    meanVariation,
    greatestVariation,
    verticalHorizontalDiff,
    thermalDriftPerC: Number(thermalCoeff.toFixed(3)),
    averageAmplitudeDeg,
    beatErrorMs,
    coscCertified,
    checks,
  };
}

/**
 * Formats chronograph elapsed milliseconds into MM:SS.cc (hundredths of a second).
 */
export function formatChronoTime(elapsedMs: number): string {
  const safe = Math.max(0, Math.floor(elapsedMs));
  const minutes = Math.floor(safe / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

/**
 * Computes tachymeter speed (km/h over a measured 1 km course) for valid bezel scale [7.2s..60s] -> [500..60 km/h].
 */
export function computeTachymeterSpeed(elapsedMs: number): number | null {
  const sec = elapsedMs / 1000;
  if (sec < 7.2 || sec > 60) return null;
  return Math.round(3600 / sec);
}

/**
 * Appends a new split lap to the chronograph telemetry history.
 */
export function recordChronographLap(
  existingLaps: ChronographLap[],
  cumulativeMs: number,
): ChronographLap[] {
  const safeTotal = Math.max(0, Math.round(cumulativeMs));
  const previousTotal = existingLaps.length > 0 ? existingLaps[0].cumulativeMs : 0;
  const splitMs = Math.max(0, safeTotal - previousTotal);
  const nextLap: ChronographLap = {
    lapNumber: existingLaps.length > 0 ? existingLaps[0].lapNumber + 1 : 1,
    cumulativeMs: safeTotal,
    splitMs,
    tachymeterKmh: computeTachymeterSpeed(splitMs > 0 ? splitMs : safeTotal),
  };
  return [nextLap, ...existingLaps].slice(0, 24);
}
