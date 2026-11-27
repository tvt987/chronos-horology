import { describe, expect, it } from 'vitest';
import { CALIBRES, getCalibreById } from '../../data/horologyCatalog';
import { EscapementSynth } from '../escapementSynth';
import {
  GEAR_RATIOS,
  clamp,
  computeBalanceAmplitudeDeg,
  computeBarrelTorqueCurve,
  computeCoscAudit,
  computeMovementAngles,
  computeTachymeterSpeed,
  computeTorqueRatio,
  formatChronoTime,
  recordChronographLap,
  windMainspring,
} from '../horologyEngine';

describe('Horology Physics & Gear Train Kinematics', () => {
  it('1. clamps values accurately to bounds', () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(6.5, 0, 10)).toBe(6.5);
  });

  it('2. defines exact Swiss gear train standard periods', () => {
    expect(GEAR_RATIOS.tourbillonPeriodSec).toBe(60);
    expect(GEAR_RATIOS.fourthWheelPeriodSec).toBe(60);
    expect(GEAR_RATIOS.thirdWheelPeriodSec).toBe(450);
    expect(GEAR_RATIOS.centerWheelPeriodSec).toBe(3600);
    expect(GEAR_RATIOS.hourWheelPeriodSec).toBe(43200);
    expect(GEAR_RATIOS.barrelPeriodSec).toBe(21600);
    expect(GEAR_RATIOS.escapeWheelTeeth).toBe(15);
  });

  it('3. completes exactly 1 full tourbillon cage revolution per 60 seconds', () => {
    const a0 = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 0,
      chronoElapsedMs: 0,
      powerReserveHours: 60,
    });
    const a60 = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 60,
      chronoElapsedMs: 0,
      powerReserveHours: 60,
    });
    expect(Math.abs(a60.tourbillonCageRad - a0.tourbillonCageRad)).toBeCloseTo(
      Math.PI * 2,
      6,
    );
  });

  it('4. couples minute hand and hour hand at exact 12:1 reduction ratio', () => {
    const a = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 1800, // 30 minutes
      chronoElapsedMs: 0,
      powerReserveHours: 60,
    });
    expect(Math.abs(a.minuteHandRad)).toBeCloseTo(Math.PI, 6);
    expect(Math.abs(a.hourHandRad)).toBeCloseTo(Math.PI / 12, 6);
    expect(a.minuteHandRad / a.hourHandRad).toBeCloseTo(12, 5);
  });

  it('5. rotates meshing gears in alternating directions (fourth/third/center/barrel)', () => {
    const a = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 120,
      chronoElapsedMs: 0,
      powerReserveHours: 60,
    });
    expect(a.fourthWheelRad).toBeLessThan(0);
    expect(a.thirdWheelRad).toBeGreaterThan(0);
    expect(a.centerWheelRad).toBeLessThan(0);
    expect(a.mainspringBarrelRad).toBeGreaterThan(0);
  });

  it('6. couples third wheel to fourth wheel at exact 7.5:1 ratio (450s vs 60s)', () => {
    const a = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 450,
      chronoElapsedMs: 0,
      powerReserveHours: 70,
    });
    expect(Math.abs(a.fourthWheelRad / a.thirdWheelRad)).toBeCloseTo(7.5, 5);
  });

  it('7. couples center wheel to third wheel at exact 8:1 ratio (3600s vs 450s)', () => {
    const a = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 3600,
      chronoElapsedMs: 0,
      powerReserveHours: 70,
    });
    expect(Math.abs(a.thirdWheelRad / a.centerWheelRad)).toBeCloseTo(8, 5);
  });

  it('8. adds crown winding boost directly to mainspring barrel angle', () => {
    const base = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 100,
      chronoElapsedMs: 0,
      powerReserveHours: 50,
      windingBoostRad: 0,
    });
    const wound = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 100,
      chronoElapsedMs: 0,
      powerReserveHours: 50,
      windingBoostRad: 3.5,
    });
    expect(wound.mainspringBarrelRad - base.mainspringBarrelRad).toBeCloseTo(3.5, 6);
  });

  it('9. oscillates 4Hz balance wheel at peak positive deflection at 1/16s (quarter period)', () => {
    const a = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 1 / 16,
      chronoElapsedMs: 0,
      powerReserveHours: 72,
    });
    expect(a.balanceWheelRad).toBeGreaterThan(1.2);
    expect(a.hairspringScale).toBeGreaterThan(1.04);
  });

  it('10. oscillates 4Hz balance wheel at peak negative deflection at 3/16s', () => {
    const a = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 3 / 16,
      chronoElapsedMs: 0,
      powerReserveHours: 72,
    });
    expect(a.balanceWheelRad).toBeLessThan(-1.2);
    expect(a.hairspringScale).toBeLessThan(0.96);
  });

  it('11. oscillates 5Hz Rattrapante balance wheel faster (zero crossing at 0.1s)', () => {
    const a = computeMovementAngles({
      calibreId: 'rattrapante',
      simTimeSec: 0.1,
      chronoElapsedMs: 0,
      powerReserveHours: 60,
    });
    expect(Math.abs(a.balanceWheelRad)).toBeLessThan(0.0001);
  });

  it('12. halts balance wheel and gear train when power reserve is exhausted (0h)', () => {
    const a = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 125.125,
      chronoElapsedMs: 0,
      powerReserveHours: 0,
    });
    expect(a.balanceWheelRad).toBe(0);
    expect(a.tourbillonCageRad).toBe(-0);
    expect(a.escapeWheelRad).toBe(-0);
  });

  it('13. sweeps chronograph seconds hand 1 full turn per 60,000 ms', () => {
    const half = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 0,
      chronoElapsedMs: 30_000,
      powerReserveHours: 50,
    });
    expect(Math.abs(half.chronoSecondsRad)).toBeCloseTo(Math.PI, 6);
  });

  it('14. sweeps chronograph 30-minute register hand 180 deg at 15 minutes', () => {
    const q = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 0,
      chronoElapsedMs: 15 * 60 * 1000,
      powerReserveHours: 50,
    });
    expect(Math.abs(q.chronoMinutesRad)).toBeCloseTo(Math.PI, 6);
  });

  it('15. rotates power reserve needle monotonically from empty to full', () => {
    const empty = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 0,
      chronoElapsedMs: 0,
      powerReserveHours: 0,
    });
    const full = computeMovementAngles({
      calibreId: 't01',
      simTimeSec: 0,
      chronoElapsedMs: 0,
      powerReserveHours: 72,
    });
    expect(empty.powerReserveNeedleRad).toBeGreaterThan(full.powerReserveNeedleRad);
  });
});

describe('72-Hour Mainspring Barrel Torque & Winding Physics', () => {
  it('16. returns 0 torque ratio when reserve is empty', () => {
    expect(computeTorqueRatio(0)).toBe(0);
    expect(computeTorqueRatio(-0.2)).toBe(0);
  });

  it('17. models slight full-wind overbank torque above 1.00 at 100% reserve', () => {
    expect(computeTorqueRatio(1.0)).toBeGreaterThan(1.0);
    expect(computeTorqueRatio(1.0)).toBeLessThanOrEqual(1.05);
  });

  it('18. maintains broad isochronous torque plateau between 20% and 90% reserve', () => {
    const t20 = computeTorqueRatio(0.2);
    const t50 = computeTorqueRatio(0.5);
    const t90 = computeTorqueRatio(0.9);
    expect(t20).toBeGreaterThan(0.84);
    expect(t50).toBeGreaterThan(t20);
    expect(t90).toBeGreaterThan(t50);
    expect(t90 - t20).toBeLessThan(0.16);
  });

  it('19. exhibits rapid torque roll-off below 18% reserve', () => {
    const t18 = computeTorqueRatio(0.18);
    const t05 = computeTorqueRatio(0.05);
    expect(t18 - t05).toBeGreaterThan(0.35);
  });

  it('20. computes healthy balance amplitude (270°-315°) at full wind for all calibres', () => {
    for (const cal of CALIBRES) {
      const amp = computeBalanceAmplitudeDeg(cal.id, 1.0, 'horizontal');
      expect(amp).toBeGreaterThanOrEqual(280);
      expect(amp).toBeLessThanOrEqual(320);
    }
  });

  it('21. yields lower amplitude in vertical orientation than horizontal (gravitational friction)', () => {
    const h = computeBalanceAmplitudeDeg('t01', 0.8, 'horizontal');
    const v = computeBalanceAmplitudeDeg('t01', 0.8, 'vertical');
    expect(v).toBeLessThan(h);
    expect(h - v).toBeCloseTo(9, 1);
  });

  it('22. returns 0 amplitude at 0% power reserve', () => {
    expect(computeBalanceAmplitudeDeg('t01', 0, 'horizontal')).toBe(0);
    expect(computeBalanceAmplitudeDeg('perpetual', 0, 'vertical')).toBe(0);
  });

  it('23. generates requested number of samples for barrel torque curve', () => {
    const curve = computeBarrelTorqueCurve('t01', 25);
    expect(curve).toHaveLength(25);
    expect(curve[0].hoursElapsed).toBe(0);
    expect(curve[0].powerReserveHours).toBe(72);
    expect(curve[24].hoursElapsed).toBe(72);
    expect(curve[24].powerReserveHours).toBe(0);
  });

  it('24. enforces monotonic decrease of barrel torque across 72-hour discharge', () => {
    const curve = computeBarrelTorqueCurve('t01', 25);
    for (let i = 1; i < curve.length; i += 1) {
      expect(curve[i].torqueNmm).toBeLessThanOrEqual(curve[i - 1].torqueNmm);
    }
  });

  it('25. adapts torque curve max duration to calibre power reserve (65h vs 80h)', () => {
    const cRatt = computeBarrelTorqueCurve('rattrapante', 15);
    const cPerp = computeBarrelTorqueCurve('perpetual', 15);
    expect(cRatt[0].powerReserveHours).toBe(65);
    expect(cPerp[0].powerReserveHours).toBe(80);
  });

  it('26. winds mainspring by +12h per crown action without exceeding max reserve', () => {
    expect(windMainspring('t01', 40, 12)).toBe(52);
    expect(windMainspring('t01', 66, 12)).toBe(72);
    expect(windMainspring('perpetual', 75, 12)).toBe(80);
  });

  it('27. ignores negative wind increments cleanly', () => {
    expect(windMainspring('t01', 30, -10)).toBe(30);
  });
});

describe('COSC ISO 3159 6-Position Chronometer Audit', () => {
  it('28. evaluates all 6 standard COSC orientations (DU, DD, CD, CL, CU, CR)', () => {
    const report = computeCoscAudit('t01', 64, 23);
    expect(report.positions.map((p) => p.id)).toEqual([
      'DU',
      'DD',
      'CD',
      'CL',
      'CU',
      'CR',
    ]);
  });

  it('29. certifies all 3 flagship tourbillon calibres as COSC PASS at 80% reserve & 23°C', () => {
    for (const cal of CALIBRES) {
      const report = computeCoscAudit(cal.id, cal.powerReserveHours * 0.8, 23);
      expect(report.coscCertified).toBe(true);
      expect(report.meanDailyRate).toBeGreaterThanOrEqual(-4.0);
      expect(report.meanDailyRate).toBeLessThanOrEqual(6.0);
      expect(report.meanVariation).toBeLessThanOrEqual(2.0);
      expect(report.greatestVariation).toBeLessThanOrEqual(5.0);
    }
  });

  it('30. fails COSC certification when mainspring reserve is exhausted (0h)', () => {
    const report = computeCoscAudit('t01', 0, 23);
    expect(report.coscCertified).toBe(false);
    expect(report.averageAmplitudeDeg).toBe(0);
  });

  it('31. remains COSC certified across 8°C Cold and 38°C Tropical thermal chambers', () => {
    const cold = computeCoscAudit('t01', 60, 8);
    const hot = computeCoscAudit('t01', 60, 38);
    expect(cold.coscCertified).toBe(true);
    expect(hot.coscCertified).toBe(true);
    expect(hot.meanDailyRate).toBeGreaterThan(cold.meanDailyRate);
  });

  it('32. models lower thermal drift for silicon-anchor 5Hz Rattrapante calibre', () => {
    const t01 = computeCoscAudit('t01', 60, 38);
    const ratt = computeCoscAudit('rattrapante', 55, 38);
    expect(ratt.thermalDriftPerC).toBeLessThan(t01.thermalDriftPerC);
  });

  it('33. maintains tiny vertical-vs-horizontal difference due to flying tourbillon poise averaging', () => {
    const report = computeCoscAudit('t01', 64, 23);
    expect(Math.abs(report.verticalHorizontalDiff)).toBeLessThan(1.0);
    expect(report.checks.vhDiffPass).toBe(true);
  });

  it('34. raises beat error slightly under critically low power reserve (<15%)', () => {
    const healthy = computeCoscAudit('t01', 60, 23);
    const low = computeCoscAudit('t01', 5, 23);
    expect(low.beatErrorMs).toBeGreaterThan(healthy.beatErrorMs);
  });

  it('35. clamps out-of-range power reserve inputs inside COSC audit', () => {
    const over = computeCoscAudit('t01', 200, 23);
    const under = computeCoscAudit('t01', -10, 23);
    expect(over.powerReserveHours).toBe(72);
    expect(over.powerReservePct).toBe(100);
    expect(under.powerReserveHours).toBe(0);
    expect(under.powerReservePct).toBe(0);
  });
});

describe('Chronograph Stopwatch, Split-Laps & Tachymeter Math', () => {
  it('36. formats zero and sub-second milliseconds into MM:SS.cc', () => {
    expect(formatChronoTime(0)).toBe('00:00.00');
    expect(formatChronoTime(540)).toBe('00:00.54');
    expect(formatChronoTime(-100)).toBe('00:00.00');
  });

  it('37. formats multi-minute chronograph intervals accurately', () => {
    expect(formatChronoTime(65_430)).toBe('01:05.43');
    expect(formatChronoTime(12 * 60_000 + 9_080)).toBe('12:09.08');
  });

  it('38. computes authentic tachymeter km/h speeds for valid [7.2s..60s] window', () => {
    expect(computeTachymeterSpeed(30_000)).toBe(120);
    expect(computeTachymeterSpeed(15_000)).toBe(240);
    expect(computeTachymeterSpeed(10_000)).toBe(360);
    expect(computeTachymeterSpeed(60_000)).toBe(60);
  });

  it('39. returns null tachymeter speed outside bezel scale (<7.2s or >60s)', () => {
    expect(computeTachymeterSpeed(4_000)).toBeNull();
    expect(computeTachymeterSpeed(65_000)).toBeNull();
  });

  it('40. records sequential split laps with exact cumulative & split deltas (newest first)', () => {
    const l1 = recordChronographLap([], 12_000);
    expect(l1).toHaveLength(1);
    expect(l1[0]).toMatchObject({
      lapNumber: 1,
      cumulativeMs: 12_000,
      splitMs: 12_000,
      tachymeterKmh: 300,
    });

    const l2 = recordChronographLap(l1, 32_000);
    expect(l2).toHaveLength(2);
    expect(l2[0]).toMatchObject({
      lapNumber: 2,
      cumulativeMs: 32_000,
      splitMs: 20_000,
      tachymeterKmh: 180,
    });
  });

  it('41. caps lap telemetry history at 24 laps cleanly', () => {
    let laps = recordChronographLap([], 1000);
    for (let i = 2; i <= 30; i += 1) {
      laps = recordChronographLap(laps, i * 1000);
    }
    expect(laps).toHaveLength(24);
    expect(laps[0].lapNumber).toBe(30);
  });
});

describe('Web Audio 4Hz/5Hz Escapement Synthesizer (Headless & Node Safety)', () => {
  it('42. initializes cleanly in Node/SSR without throwing errors', () => {
    const synth = new EscapementSynth();
    expect(synth.isRunning()).toBe(false);
    expect(synth.getFrequencyHz()).toBe(4.0);
  });

  it('43. switches between 4Hz (28,800 vph) and 5Hz (36,000 vph) safely', () => {
    const synth = new EscapementSynth();
    synth.setFrequencyHz(5.0);
    expect(synth.getFrequencyHz()).toBe(5.0);
    synth.setFrequencyHz(4.0);
    expect(synth.getFrequencyHz()).toBe(4.0);
  });

  it('44. handles start/stop/toggle/clicks/dispose safely when AudioContext is absent', () => {
    const synth = new EscapementSynth();
    expect(synth.start()).toBe(false);
    expect(synth.toggle()).toBe(false);
    expect(() => synth.setBeatErrorMs(0.25)).not.toThrow();
    expect(() => synth.playCrownClick()).not.toThrow();
    expect(() => synth.playPusherClick()).not.toThrow();
    expect(() => synth.stop()).not.toThrow();
    expect(() => synth.dispose()).not.toThrow();
  });

  it('45. returns valid fallback calibre when looking up unknown id', () => {
    const fallback = getCalibreById('unknown' as never);
    expect(fallback.id).toBe('t01');
  });
});
