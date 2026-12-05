import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  GEAR_DIRECTIONS,
  GEAR_RATIOS,
  computeCoscAudit,
  evaluateTimeWarpedKinematics,
} from '../horologyEngine';
import {
  TIMEGRAPHER_BOUNDS,
  WITSCHI_IMPULSE_MARKERS,
  computeAcousticImpulseEnvelope,
  computeAcousticImpulseMagnitude,
  computeTimegrapherReading,
} from '../timegrapherEngine';
import type { CalibreId, ThermalChamberC, TimegrapherPosition } from '../../types/horology';

interface GoldenVectorsSchema {
  schemaVersion: string;
  gearTrainSpecification: {
    escapeWheelTeeth: number;
    elements: Array<{
      id: keyof typeof GEAR_DIRECTIONS;
      label: string;
      periodSec: number;
      direction: '-Z' | '+Z';
      sign: -1 | 1;
    }>;
  };
  coscIso3159Corridor: {
    minDailyRateSecPerDay: number;
    maxDailyRateSecPerDay: number;
    maxMeanVariationSecPerDay: number;
    maxGreatestVariationSecPerDay: number;
    minVhDiffSecPerDay: number;
    maxVhDiffSecPerDay: number;
    minCertifiedAmplitudeDeg: number;
    maxBeatErrorMs: number;
  };
  witschiImpulseMarkers: {
    unlockingPhase: number;
    palletImpulsePhase: number;
    escapeDropPhase: number;
    unlockingGain: number;
    palletImpulseGain: number;
    escapeDropGain: number;
    samples: Array<{
      phase: number;
      amplitudeDeg: number;
      expectedMagnitude: number;
      expectedEnvelope: number;
    }>;
  };
  kinematicsAndTimeWarpVectors: Array<{
    calibreId: CalibreId;
    wallClockSec: number;
    timeWarp: 1 | 60 | 3600;
    powerReserveHours: number;
    windingBoostRad: number;
    expected: {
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
    };
  }>;
  coscAuditVectors: Array<{
    calibreId: CalibreId;
    powerReserveHours: number;
    temperatureC: ThermalChamberC;
    expected: {
      calibreCode: string;
      meanDailyRate: number;
      meanVariation: number;
      greatestVariation: number;
      verticalHorizontalDiff: number;
      averageAmplitudeDeg: number;
      beatErrorMs: number;
      coscCertified: boolean;
      positions: Array<{
        id: string;
        rateSecPerDay: number;
        amplitudeDeg: number;
        beatErrorMs: number;
        withinTolerance: boolean;
      }>;
    };
  }>;
  timegrapherVectors: Array<{
    calibreId: CalibreId;
    regulatorOffsetSecPerDay: number;
    beatErrorMs: number;
    liftAngleDeg: number;
    position: TimegrapherPosition;
    powerReserveHours: number;
    temperatureC: ThermalChamberC;
    expected: {
      calibreCode: string;
      frequencyVph: number;
      frequencyHz: number;
      beatPeriodMs: number;
      effectiveRateSecPerDay: number;
      amplitudeDeg: number;
      beatErrorMs: number;
      liftAngleDeg: number;
      slopePxPerSec: number;
      lineSeparationPx: number;
      coscRatePass: boolean;
      coscAmplitudePass: boolean;
      coscBeatErrorPass: boolean;
      coscPass: boolean;
      gradeLabel: string;
    };
  }>;
}

const goldenPath = resolve(__dirname, '../../../tests/golden_vectors.json');
const GOLDEN: GoldenVectorsSchema = JSON.parse(readFileSync(goldenPath, 'utf-8'));

describe('Shared Golden Vectors Cross-Language Parity (TypeScript <-> .NET 10)', () => {
  it('verifies exact ADR-001 gear train periods and rotation directions (-Z / +Z)', () => {
    expect(GEAR_RATIOS.escapeWheelTeeth).toBe(GOLDEN.gearTrainSpecification.escapeWheelTeeth);

    const periodMap: Record<keyof typeof GEAR_DIRECTIONS, number> = {
      tourbillon: GEAR_RATIOS.tourbillonPeriodSec,
      fourthWheel: GEAR_RATIOS.fourthWheelPeriodSec,
      thirdWheel: GEAR_RATIOS.thirdWheelPeriodSec,
      centerWheel: GEAR_RATIOS.centerWheelPeriodSec,
      hourWheel: GEAR_RATIOS.hourWheelPeriodSec,
      mainspringBarrel: GEAR_RATIOS.barrelPeriodSec,
    };

    for (const elem of GOLDEN.gearTrainSpecification.elements) {
      expect(periodMap[elem.id]).toBe(elem.periodSec);
      expect(GEAR_DIRECTIONS[elem.id]).toBe(elem.direction);
    }

    // Exact reduction ratios: Third 7.5:1 vs Fourth, Center 8.0:1 vs Third, Hour 12.0:1 vs Center
    expect(GEAR_RATIOS.thirdWheelPeriodSec / GEAR_RATIOS.fourthWheelPeriodSec).toBe(7.5);
    expect(GEAR_RATIOS.centerWheelPeriodSec / GEAR_RATIOS.thirdWheelPeriodSec).toBe(8.0);
    expect(GEAR_RATIOS.hourWheelPeriodSec / GEAR_RATIOS.centerWheelPeriodSec).toBe(12.0);
  });

  it('verifies exact kinematics and 4.0/5.0 Hz balance clamp across 1x / 60x / 3600x time-warp', () => {
    for (const vec of GOLDEN.kinematicsAndTimeWarpVectors) {
      const actual = evaluateTimeWarpedKinematics({
        calibreId: vec.calibreId,
        wallClockSec: vec.wallClockSec,
        timeWarp: vec.timeWarp,
        powerReserveHours: vec.powerReserveHours,
        windingBoostRad: vec.windingBoostRad,
      });

      expect(actual.effectiveGearSimSec).toBeCloseTo(vec.expected.effectiveGearSimSec, 6);
      expect(actual.clampedBalanceFrequencyHz).toBe(vec.expected.clampedBalanceFrequencyHz);
      expect(actual.clampedBalanceFrequencyVph).toBe(vec.expected.clampedBalanceFrequencyVph);
      expect(actual.tourbillonCageRad).toBeCloseTo(vec.expected.tourbillonCageRad, 5);
      expect(actual.fourthWheelRad).toBeCloseTo(vec.expected.fourthWheelRad, 5);
      expect(actual.thirdWheelRad).toBeCloseTo(vec.expected.thirdWheelRad, 5);
      expect(actual.centerWheelRad).toBeCloseTo(vec.expected.centerWheelRad, 5);
      expect(actual.hourWheelUnwrappedRad).toBeCloseTo(vec.expected.hourWheelUnwrappedRad, 5);
      expect(actual.hourHandRad).toBeCloseTo(vec.expected.hourHandRad, 5);
      expect(actual.minuteHandRad).toBeCloseTo(vec.expected.minuteHandRad, 5);
      expect(actual.mainspringBarrelRad).toBeCloseTo(vec.expected.mainspringBarrelRad, 5);
      expect(actual.balanceWheelRad).toBeCloseTo(vec.expected.balanceWheelRad, 5);
      expect(actual.hairspringScale).toBeCloseTo(vec.expected.hairspringScale, 5);
      expect(actual.escapeWheelRad).toBeCloseTo(vec.expected.escapeWheelRad, 5);
    }

    // Explicit invariance: 60x vs 3600x at identical wallClockSec keeps balance wheel identical!
    const w60 = evaluateTimeWarpedKinematics({
      calibreId: 't01',
      wallClockSec: 1.0625,
      timeWarp: 60,
      powerReserveHours: 72,
    });
    const w3600 = evaluateTimeWarpedKinematics({
      calibreId: 't01',
      wallClockSec: 1.0625,
      timeWarp: 3600,
      powerReserveHours: 72,
    });
    expect(w3600.balanceWheelRad).toBe(w60.balanceWheelRad);
    expect(w3600.hairspringScale).toBe(w60.hairspringScale);
    expect(Math.abs(w3600.tourbillonCageRad / w60.tourbillonCageRad)).toBeCloseTo(60, 4);
  });

  it('verifies ISO 3159 COSC -4.0 / +6.0 s/d corridor and 6-position chronometer golden vectors', () => {
    expect(TIMEGRAPHER_BOUNDS.coscRateMin).toBe(GOLDEN.coscIso3159Corridor.minDailyRateSecPerDay);
    expect(TIMEGRAPHER_BOUNDS.coscRateMax).toBe(GOLDEN.coscIso3159Corridor.maxDailyRateSecPerDay);
    expect(TIMEGRAPHER_BOUNDS.coscBeatErrorMax).toBe(GOLDEN.coscIso3159Corridor.maxBeatErrorMs);

    for (const vec of GOLDEN.coscAuditVectors) {
      const actual = computeCoscAudit(vec.calibreId, vec.powerReserveHours, vec.temperatureC);
      expect(actual.calibreCode).toBe(vec.expected.calibreCode);
      expect(actual.meanDailyRate).toBeCloseTo(vec.expected.meanDailyRate, 2);
      expect(actual.meanVariation).toBeCloseTo(vec.expected.meanVariation, 2);
      expect(actual.greatestVariation).toBeCloseTo(vec.expected.greatestVariation, 2);
      expect(actual.verticalHorizontalDiff).toBeCloseTo(vec.expected.verticalHorizontalDiff, 2);
      expect(actual.averageAmplitudeDeg).toBeCloseTo(vec.expected.averageAmplitudeDeg, 1);
      expect(actual.beatErrorMs).toBeCloseTo(vec.expected.beatErrorMs, 2);
      expect(actual.coscCertified).toBe(vec.expected.coscCertified);

      vec.expected.positions.forEach((expPos, idx) => {
        const actPos = actual.positions[idx];
        expect(actPos.id).toBe(expPos.id);
        expect(actPos.rateSecPerDay).toBeCloseTo(expPos.rateSecPerDay, 2);
        expect(actPos.amplitudeDeg).toBeCloseTo(expPos.amplitudeDeg, 1);
        expect(actPos.beatErrorMs).toBeCloseTo(expPos.beatErrorMs, 2);
        expect(actPos.withinTolerance).toBe(expPos.withinTolerance);
      });
    }
  });

  it('verifies Witschi 0.14 / 0.24 / 0.36 3-peak impulse markers and acoustic timegrapher readings', () => {
    expect(WITSCHI_IMPULSE_MARKERS.unlockingPhase).toBe(GOLDEN.witschiImpulseMarkers.unlockingPhase);
    expect(WITSCHI_IMPULSE_MARKERS.palletImpulsePhase).toBe(GOLDEN.witschiImpulseMarkers.palletImpulsePhase);
    expect(WITSCHI_IMPULSE_MARKERS.escapeDropPhase).toBe(GOLDEN.witschiImpulseMarkers.escapeDropPhase);

    // Local peak dominance at 0.14, 0.24, 0.36 over neighboring valleys
    const mUnlock = computeAcousticImpulseMagnitude(0.14, 300);
    const mValley1 = computeAcousticImpulseMagnitude(0.19, 300);
    const mImpulse = computeAcousticImpulseMagnitude(0.24, 300);
    const mValley2 = computeAcousticImpulseMagnitude(0.30, 300);
    const mDrop = computeAcousticImpulseMagnitude(0.36, 300);
    expect(mUnlock).toBeGreaterThan(mValley1);
    expect(mImpulse).toBeGreaterThan(mUnlock);
    expect(mImpulse).toBeGreaterThan(mValley2);
    expect(mDrop).toBeGreaterThan(mValley2);

    for (const s of GOLDEN.witschiImpulseMarkers.samples) {
      expect(computeAcousticImpulseMagnitude(s.phase, s.amplitudeDeg)).toBeCloseTo(
        s.expectedMagnitude,
        3,
      );
      expect(computeAcousticImpulseEnvelope(s.phase, s.amplitudeDeg)).toBeCloseTo(
        s.expectedEnvelope,
        3,
      );
    }

    for (const vec of GOLDEN.timegrapherVectors) {
      const actual = computeTimegrapherReading({
        calibreId: vec.calibreId,
        regulatorOffsetSecPerDay: vec.regulatorOffsetSecPerDay,
        beatErrorMs: vec.beatErrorMs,
        liftAngleDeg: vec.liftAngleDeg,
        position: vec.position,
        powerReserveHours: vec.powerReserveHours,
        temperatureC: vec.temperatureC,
      });

      expect(actual.calibreCode).toBe(vec.expected.calibreCode);
      expect(actual.frequencyVph).toBe(vec.expected.frequencyVph);
      expect(actual.frequencyHz).toBe(vec.expected.frequencyHz);
      expect(actual.beatPeriodMs).toBeCloseTo(vec.expected.beatPeriodMs, 1);
      expect(actual.effectiveRateSecPerDay).toBeCloseTo(vec.expected.effectiveRateSecPerDay, 2);
      expect(actual.amplitudeDeg).toBeCloseTo(vec.expected.amplitudeDeg, 1);
      expect(actual.beatErrorMs).toBeCloseTo(vec.expected.beatErrorMs, 2);
      expect(actual.liftAngleDeg).toBeCloseTo(vec.expected.liftAngleDeg, 1);
      expect(actual.slopePxPerSec).toBeCloseTo(vec.expected.slopePxPerSec, 2);
      expect(actual.lineSeparationPx).toBeCloseTo(vec.expected.lineSeparationPx, 2);
      expect(actual.coscRatePass).toBe(vec.expected.coscRatePass);
      expect(actual.coscAmplitudePass).toBe(vec.expected.coscAmplitudePass);
      expect(actual.coscBeatErrorPass).toBe(vec.expected.coscBeatErrorPass);
      expect(actual.coscPass).toBe(vec.expected.coscPass);
      expect(actual.gradeLabel).toBe(vec.expected.gradeLabel);
    }
  });
});
