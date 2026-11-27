import { getCalibreById } from '../data/horologyCatalog';
import type {
  BarrelArchitectureId,
  CalibreId,
  HairspringAlloyId,
  IsochronismArchitectureSummary,
  IsochronismSamplePoint,
  IsochronismSimulationInput,
  IsochronismSimulationReport,
  MagneticFieldGauss,
  ThermalChamberC,
} from '../types/horology';

export const ISOCHRONISM_RESERVE_HOURS = 72;
export const ISOCHRONISM_SAMPLE_STEP_HOURS = 3;
export const COSC_RATE_MIN_SD = -4.0;
export const COSC_RATE_MAX_SD = 6.0;
export const COSC_AMPLITUDE_MIN_DEG = 225.0;
export const COSC_SPREAD_MAX_SD = 5.0;
export const METAS_MAGNETIC_DRIFT_MAX_SD = 2.0;

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function roundTo(val: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

/**
 * Computes normalized mainspring barrel torque ratio across the 72-hour power reserve.
 * - Standard Single Barrel: classic S-curve with full-wind overbank knock (1.04) and steep tail drop (0.36).
 * - Chronos Twin-Barrel Constant-Force Remontoir: flat isochronous plateau (0.985 -> 0.945) across 0h..63h.
 */
export function computeBarrelArchitectureTorqueRatio(
  architecture: BarrelArchitectureId,
  remainingRatio: number,
): number {
  const rem = clamp(remainingRatio, 0, 1);

  if (architecture === 'twin-barrel-remontoir') {
    if (rem >= 0.12) {
      const t = (rem - 0.12) / 0.88;
      return 0.945 + 0.04 * Math.pow(t, 0.55);
    }
    const tail = rem / 0.12;
    return 0.835 + 0.11 * Math.pow(tail, 0.8);
  }

  // Standard Single Barrel discharge curve
  if (rem >= 0.88) {
    const surge = (rem - 0.88) / 0.12;
    return 0.96 + 0.08 * surge;
  }
  if (rem >= 0.22) {
    const mid = (rem - 0.22) / 0.66;
    return 0.68 + 0.28 * Math.pow(mid, 0.85);
  }
  const tail = rem / 0.22;
  return 0.36 + 0.32 * Math.pow(tail, 0.75);
}

/**
 * Models magnetic field perturbation on hairspring & escapement under 0 / 1,000 / 15,000 Gauss exposure.
 * Diamagnetic Monocrystalline Silicon (Si14) remains COSC/METAS immune up to 15,000 Gauss,
 * whereas Ferromagnetic Nivarox-1 magnetizes severely (coil sticking -> large positive rate jump & amplitude collapse).
 */
export function computeMagneticPerturbation(
  alloy: HairspringAlloyId,
  magneticFieldGauss: MagneticFieldGauss,
): { rateDriftSecPerDay: number; amplitudeLossDeg: number } {
  if (magneticFieldGauss === 0) {
    return { rateDriftSecPerDay: 0, amplitudeLossDeg: 0 };
  }

  if (alloy === 'silicon-si14') {
    if (magneticFieldGauss === 1000) {
      return { rateDriftSecPerDay: 0.08, amplitudeLossDeg: 0.4 };
    }
    return { rateDriftSecPerDay: 0.45, amplitudeLossDeg: 2.2 };
  }

  // Ferromagnetic Nivarox-1 alloy
  if (magneticFieldGauss === 1000) {
    return { rateDriftSecPerDay: 7.8, amplitudeLossDeg: 18.0 };
  }
  return { rateDriftSecPerDay: 28.5, amplitudeLossDeg: 78.0 };
}

/**
 * Models COSC ISO 3159 thermal shock rate & lubricant viscosity effects at 8°C / 23°C / 38°C.
 */
export function computeThermalShockEffect(
  alloy: HairspringAlloyId,
  temperatureC: ThermalChamberC,
): { rateDriftSecPerDay: number; amplitudeAdjustmentDeg: number } {
  const coeff = alloy === 'silicon-si14' ? 0.022 : 0.095;
  const rateDriftSecPerDay = roundTo((temperatureC - 23) * coeff, 2);
  const amplitudeAdjustmentDeg =
    temperatureC === 8 ? -5.5 : temperatureC === 38 ? 2.0 : 0.0;
  return { rateDriftSecPerDay, amplitudeAdjustmentDeg };
}

function getCalibreIsochronismBase(calibreId: CalibreId): {
  calibreCode: string;
  nominalTorqueNmm: number;
  baseMaxAmplitudeDeg: number;
  baseRateSecPerDay: number;
} {
  const spec = getCalibreById(calibreId);
  if (spec.id === 'rattrapante') {
    return {
      calibreCode: spec.code,
      nominalTorqueNmm: spec.nominalTorqueNmm,
      baseMaxAmplitudeDeg: 308,
      baseRateSecPerDay: 0.65,
    };
  }
  if (spec.id === 'perpetual') {
    return {
      calibreCode: spec.code,
      nominalTorqueNmm: spec.nominalTorqueNmm,
      baseMaxAmplitudeDeg: 315,
      baseRateSecPerDay: 0.75,
    };
  }
  return {
    calibreCode: spec.code,
    nominalTorqueNmm: spec.nominalTorqueNmm,
    baseMaxAmplitudeDeg: 312,
    baseRateSecPerDay: 0.8,
  };
}

function evaluateArchitectureSeries(
  calibreId: CalibreId,
  architecture: BarrelArchitectureId,
  temperatureC: ThermalChamberC,
  magneticFieldGauss: MagneticFieldGauss,
  hairspringAlloy: HairspringAlloyId,
): {
  series: IsochronismSamplePoint[];
  summary: IsochronismArchitectureSummary;
  checks: IsochronismSimulationReport['checks'];
} {
  const base = getCalibreIsochronismBase(calibreId);
  const thermal = computeThermalShockEffect(hairspringAlloy, temperatureC);
  const magnetic = computeMagneticPerturbation(hairspringAlloy, magneticFieldGauss);

  const series: IsochronismSamplePoint[] = [];
  const stepCount = ISOCHRONISM_RESERVE_HOURS / ISOCHRONISM_SAMPLE_STEP_HOURS;

  for (let i = 0; i <= stepCount; i += 1) {
    const hour = i * ISOCHRONISM_SAMPLE_STEP_HOURS;
    const remainingRatio = clamp(1 - hour / ISOCHRONISM_RESERVE_HOURS, 0, 1);
    const torqueRatio = computeBarrelArchitectureTorqueRatio(architecture, remainingRatio);
    const torqueNmm = roundTo(base.nominalTorqueNmm * torqueRatio, 2);

    const rawAmp =
      architecture === 'twin-barrel-remontoir'
        ? base.baseMaxAmplitudeDeg * (0.46 + 0.54 * torqueRatio) +
          thermal.amplitudeAdjustmentDeg -
          magnetic.amplitudeLossDeg
        : base.baseMaxAmplitudeDeg * (0.52 + 0.48 * torqueRatio) +
          thermal.amplitudeAdjustmentDeg -
          magnetic.amplitudeLossDeg;
    const amplitudeDeg = roundTo(clamp(rawAmp, 120, 315), 1);

    let isochronismDrift: number;
    if (architecture === 'twin-barrel-remontoir') {
      isochronismDrift = (torqueRatio - 0.96) * 4.5;
    } else {
      const overbank = torqueRatio > 1.0 ? (torqueRatio - 1.0) * 32.0 : 0;
      const midSlope = (torqueRatio - 0.88) * 7.5;
      const lowAmpDrag = amplitudeDeg < 250 ? -((250 - amplitudeDeg) * 0.14) : 0;
      isochronismDrift = overbank + midSlope + lowAmpDrag;
    }

    const rateSecPerDay = roundTo(
      base.baseRateSecPerDay +
        isochronismDrift +
        thermal.rateDriftSecPerDay +
        magnetic.rateDriftSecPerDay,
      2,
    );

    const withinCoscCorridor =
      rateSecPerDay >= COSC_RATE_MIN_SD && rateSecPerDay <= COSC_RATE_MAX_SD;

    series.push({
      hour,
      remainingPct: roundTo(remainingRatio * 100, 1),
      torqueNmm,
      torqueRatio: roundTo(torqueRatio, 3),
      amplitudeDeg,
      rateSecPerDay,
      withinCoscCorridor,
    });
  }

  const peakTorqueNmm = series[0].torqueNmm;
  const endTorqueNmm = series[series.length - 1].torqueNmm;
  const torqueDropPct = roundTo(((peakTorqueNmm - endTorqueNmm) / peakTorqueNmm) * 100, 1);

  const amplitudes = series.map((p) => p.amplitudeDeg);
  const rates = series.map((p) => p.rateSecPerDay);

  const peakAmplitudeDeg = roundTo(Math.max(...amplitudes), 1);
  const minAmplitudeDeg = roundTo(Math.min(...amplitudes), 1);
  const meanRateSecPerDay = roundTo(
    rates.reduce((sum, r) => sum + r, 0) / rates.length,
    2,
  );
  const maxRateSecPerDay = roundTo(Math.max(...rates), 2);
  const minRateSecPerDay = roundTo(Math.min(...rates), 2);
  const rateSpreadSecPerDay = roundTo(maxRateSecPerDay - minRateSecPerDay, 2);

  const corridorSamples = series.filter((p) => p.withinCoscCorridor).length;
  const hoursWithinCosc = roundTo(
    (corridorSamples / series.length) * ISOCHRONISM_RESERVE_HOURS,
    1,
  );

  const checks = {
    meanRatePass:
      meanRateSecPerDay >= COSC_RATE_MIN_SD && meanRateSecPerDay <= COSC_RATE_MAX_SD,
    corridorPass: corridorSamples === series.length,
    amplitudePass: minAmplitudeDeg >= COSC_AMPLITUDE_MIN_DEG,
    spreadPass: rateSpreadSecPerDay <= COSC_SPREAD_MAX_SD,
    magneticPass: Math.abs(magnetic.rateDriftSecPerDay) <= METAS_MAGNETIC_DRIFT_MAX_SD,
  };

  const coscMasterCertified =
    checks.meanRatePass &&
    checks.corridorPass &&
    checks.amplitudePass &&
    checks.spreadPass &&
    checks.magneticPass;

  const summary: IsochronismArchitectureSummary = {
    architecture,
    peakTorqueNmm,
    endTorqueNmm,
    torqueDropPct,
    peakAmplitudeDeg,
    minAmplitudeDeg,
    meanRateSecPerDay,
    maxRateSecPerDay,
    minRateSecPerDay,
    rateSpreadSecPerDay,
    hoursWithinCosc,
    coscMasterCertified,
    statusBadge: coscMasterCertified ? 'COSC MASTER CERTIFIED' : 'OUT OF SPEC',
  };

  return { series, summary, checks };
}

/**
 * Full 72-hour Twin-Barrel Constant-Force Remontoir vs Standard Single Barrel isochronism simulation.
 */
export function runIsochronismSimulation(
  input: IsochronismSimulationInput,
): IsochronismSimulationReport {
  const base = getCalibreIsochronismBase(input.calibreId);
  const thermal = computeThermalShockEffect(input.hairspringAlloy, input.temperatureC);
  const magnetic = computeMagneticPerturbation(
    input.hairspringAlloy,
    input.magneticFieldGauss,
  );

  const singleResult = evaluateArchitectureSeries(
    input.calibreId,
    'single-barrel',
    input.temperatureC,
    input.magneticFieldGauss,
    input.hairspringAlloy,
  );
  const twinResult = evaluateArchitectureSeries(
    input.calibreId,
    'twin-barrel-remontoir',
    input.temperatureC,
    input.magneticFieldGauss,
    input.hairspringAlloy,
  );

  const activeResult =
    input.barrelArchitecture === 'twin-barrel-remontoir' ? twinResult : singleResult;

  const singleSpread = Math.max(0.01, singleResult.summary.rateSpreadSecPerDay);
  const stabilityGainPct = roundTo(
    clamp(
      ((singleSpread - twinResult.summary.rateSpreadSecPerDay) / singleSpread) * 100,
      0,
      99.5,
    ),
    1,
  );

  const inspectionHour = roundTo(
    clamp(input.inspectionHour ?? 36, 0, ISOCHRONISM_RESERVE_HOURS),
    0,
  );

  return {
    calibreId: input.calibreId,
    calibreCode: base.calibreCode,
    activeArchitecture: input.barrelArchitecture,
    temperatureC: input.temperatureC,
    magneticFieldGauss: input.magneticFieldGauss,
    hairspringAlloy: input.hairspringAlloy,
    thermalDriftSecPerDay: thermal.rateDriftSecPerDay,
    magneticRatePerturbationSecPerDay: magnetic.rateDriftSecPerDay,
    magneticAmplitudeLossDeg: magnetic.amplitudeLossDeg,
    inspectionHour,
    singleBarrelSeries: singleResult.series,
    twinBarrelSeries: twinResult.series,
    singleBarrelSummary: singleResult.summary,
    twinBarrelSummary: twinResult.summary,
    activeSummary: activeResult.summary,
    isochronismStabilityGainPct: stabilityGainPct,
    checks: activeResult.checks,
  };
}

/**
 * Interpolates torque, amplitude, and daily rate at any hour (0..72) from a simulated series.
 */
export function sampleSeriesAtHour(
  series: IsochronismSamplePoint[],
  hour: number,
): IsochronismSamplePoint {
  if (series.length === 0) {
    return {
      hour: 0,
      remainingPct: 100,
      torqueNmm: 0,
      torqueRatio: 0,
      amplitudeDeg: 0,
      rateSecPerDay: 0,
      withinCoscCorridor: false,
    };
  }

  const clampedHour = clamp(hour, 0, ISOCHRONISM_RESERVE_HOURS);
  const exactIdx = clampedHour / ISOCHRONISM_SAMPLE_STEP_HOURS;
  const lowerIdx = Math.min(series.length - 1, Math.floor(exactIdx));
  const upperIdx = Math.min(series.length - 1, Math.ceil(exactIdx));

  if (lowerIdx === upperIdx) {
    return series[lowerIdx];
  }

  const frac = exactIdx - lowerIdx;
  const a = series[lowerIdx];
  const b = series[upperIdx];

  const rateSecPerDay = roundTo(
    a.rateSecPerDay + (b.rateSecPerDay - a.rateSecPerDay) * frac,
    2,
  );

  return {
    hour: roundTo(clampedHour, 1),
    remainingPct: roundTo(a.remainingPct + (b.remainingPct - a.remainingPct) * frac, 1),
    torqueNmm: roundTo(a.torqueNmm + (b.torqueNmm - a.torqueNmm) * frac, 2),
    torqueRatio: roundTo(a.torqueRatio + (b.torqueRatio - a.torqueRatio) * frac, 3),
    amplitudeDeg: roundTo(a.amplitudeDeg + (b.amplitudeDeg - a.amplitudeDeg) * frac, 1),
    rateSecPerDay,
    withinCoscCorridor:
      rateSecPerDay >= COSC_RATE_MIN_SD && rateSecPerDay <= COSC_RATE_MAX_SD,
  };
}
