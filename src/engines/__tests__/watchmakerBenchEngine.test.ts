import { describe, expect, it } from 'vitest';
import {
  BENCH_PHYSICS,
  captureFlybackLapSplit,
  computeBenchMainspringState,
  computeBenchTimegrapherTelemetry,
  computeDipoleFluxGauss,
  computeLoupeSampleRect,
  computeMagneticStressTelemetry,
  createInitialFlybackChronoState,
  dischargeBenchReserve,
  evaluateFlybackChronoDisplay,
  generateBenchWitschiTrace,
  pressFlybackResetPusher,
  pressStartStopPusher,
  windCrownTurns,
} from '../watchmakerBenchEngine';

describe('Watchmaker Bench Mainspring Torque & Winding Physics', () => {
  it('1. adds exactly +3.5h per manual crown turn and clamps to 72.0h ceiling', () => {
    expect(windCrownTurns(40, 1, 72)).toBe(43.5);
    expect(windCrownTurns(40, 2, 72)).toBe(47.0);
    expect(windCrownTurns(70, 2, 72)).toBe(72.0);
    expect(windCrownTurns(10, -3, 72)).toBe(10.0);
  });

  it('2. discharges power reserve proportionally with elapsed seconds and timeWarp', () => {
    expect(dischargeBenchReserve(72, 3600, 1, 72)).toBe(71);
    expect(dischargeBenchReserve(72, 60, 60, 72)).toBe(71);
    expect(dischargeBenchReserve(0.5, 3600, 1, 72)).toBe(0);
  });

  it('3. halts balance wheel (0 deg amplitude & 0 torque) when reserve is exhausted', () => {
    const empty = computeBenchMainspringState(0, 72);
    expect(empty.isRunning).toBe(false);
    expect(empty.torqueRatio).toBe(0);
    expect(empty.torqueNmm).toBe(0);
    expect(empty.balanceAmplitudeDeg).toBe(0);
  });

  it('4. spans realistic running balance wheel amplitude envelope [180 deg, 315 deg]', () => {
    const nearlyEmpty = computeBenchMainspringState(0.2, 72);
    const mid = computeBenchMainspringState(36, 72);
    const full = computeBenchMainspringState(72, 72);

    expect(nearlyEmpty.balanceAmplitudeDeg).toBeGreaterThanOrEqual(180);
    expect(nearlyEmpty.balanceAmplitudeDeg).toBeLessThan(215);
    expect(mid.balanceAmplitudeDeg).toBeGreaterThan(270);
    expect(mid.balanceAmplitudeDeg).toBeLessThan(308);
    expect(full.balanceAmplitudeDeg).toBeCloseTo(315, 1);
  });

  it('5. monotonically increases torque and mainspring coil tightness from 0h to 72h', () => {
    let prevTorque = -1;
    let prevCoil = -1;
    for (let h = 0; h <= 72; h += 6) {
      const s = computeBenchMainspringState(h, 72);
      expect(s.torqueRatio).toBeGreaterThanOrEqual(prevTorque);
      expect(s.mainspringCoilTightness).toBeGreaterThanOrEqual(prevCoil);
      prevTorque = s.torqueRatio;
      prevCoil = s.mainspringCoilTightness;
    }
  });

  it('6. exhibits broad isochronous torque plateau between 20% and 90% power reserve', () => {
    const s20 = computeBenchMainspringState(72 * 0.2, 72);
    const s90 = computeBenchMainspringState(72 * 0.9, 72);
    expect(s20.torqueRatio).toBeGreaterThan(0.84);
    expect(s90.torqueRatio - s20.torqueRatio).toBeLessThan(0.15);
  });

  it('7. introduces negative low-amplitude isochronism rate drag near exhaustion', () => {
    const low = computeBenchMainspringState(2.0, 72);
    const healthy = computeBenchMainspringState(54.0, 72);
    expect(low.balanceAmplitudeDeg).toBeLessThan(225);
    expect(low.isochronismRateDriftSecPerDay).toBeLessThan(
      healthy.isochronismRateDriftSecPerDay,
    );
  });
});

describe('Flyback Chronograph State Machine (IDLE / RUNNING / STOPPED)', () => {
  it('8. initializes in IDLE at 00:00.0 with empty laps', () => {
    const s = createInitialFlybackChronoState();
    expect(s.status).toBe('IDLE');
    expect(s.elapsedMs).toBe(0);
    expect(s.laps).toHaveLength(0);
    const disp = evaluateFlybackChronoDisplay(s, 1000);
    expect(disp.formattedTenth).toBe('00:00.0');
    expect(disp.formattedCentis).toBe('00:00.00');
  });

  it('9. transitions IDLE -> RUNNING -> STOPPED -> RUNNING via 2H Start/Stop pusher', () => {
    const s0 = createInitialFlybackChronoState();
    const s1 = pressStartStopPusher(s0, 10_000);
    expect(s1.status).toBe('RUNNING');

    const dMid = evaluateFlybackChronoDisplay(s1, 13_450);
    expect(dMid.elapsedMs).toBe(3450);
    expect(dMid.tenthSecondDigit).toBe(4);
    expect(dMid.formattedTenth).toBe('00:03.4');

    const s2 = pressStartStopPusher(s1, 15_200);
    expect(s2.status).toBe('STOPPED');
    expect(s2.accumulatedMs).toBe(5200);

    const s3 = pressStartStopPusher(s2, 20_000);
    expect(s3.status).toBe('RUNNING');
    const dResume = evaluateFlybackChronoDisplay(s3, 21_800);
    expect(dResume.elapsedMs).toBe(7000);
  });

  it('10. executes true instantaneous Geneva Flyback (4H) while RUNNING without stopping', () => {
    const s0 = createInitialFlybackChronoState();
    const running = pressStartStopPusher(s0, 1000);
    const afterFlyback = pressFlybackResetPusher(running, 16_000);

    expect(afterFlyback.status).toBe('RUNNING');
    expect(afterFlyback.accumulatedMs).toBe(0);
    expect(afterFlyback.startedAtMs).toBe(16_000);
    expect(afterFlyback.flybackCount).toBe(1);
    expect(afterFlyback.laps).toHaveLength(1);
    expect(afterFlyback.laps[0].cumulativeMs).toBe(15_000);
    expect(afterFlyback.laps[0].tachymeterKmh).toBe(240);

    const shortlyAfter = evaluateFlybackChronoDisplay(afterFlyback, 16_300);
    expect(shortlyAfter.elapsedMs).toBe(300);
    expect(shortlyAfter.formattedTenth).toBe('00:00.3');
  });

  it('11. resets STOPPED chronograph cleanly back to IDLE and clears laps on 4H press', () => {
    let s = createInitialFlybackChronoState();
    s = pressStartStopPusher(s, 0);
    s = captureFlybackLapSplit(s, 10_000);
    s = pressStartStopPusher(s, 12_000);
    expect(s.status).toBe('STOPPED');
    expect(s.laps).toHaveLength(1);

    const reset = pressFlybackResetPusher(s, 13_000);
    expect(reset.status).toBe('IDLE');
    expect(reset.elapsedMs).toBe(0);
    expect(reset.laps).toHaveLength(0);
  });

  it('12. captures sequential split laps with accurate split delta and tachymeter', () => {
    let s = pressStartStopPusher(createInitialFlybackChronoState(), 0);
    s = captureFlybackLapSplit(s, 12_000);
    s = captureFlybackLapSplit(s, 30_000);

    expect(s.laps).toHaveLength(2);
    expect(s.laps[0].lapNumber).toBe(2);
    expect(s.laps[0].cumulativeMs).toBe(30_000);
    expect(s.laps[0].splitMs).toBe(18_000);
    expect(s.laps[0].tachymeterKmh).toBe(200);
  });

  it('13. computes exact 1/10s precision sweep and 30-minute subdial angles', () => {
    const running = pressStartStopPusher(createInitialFlybackChronoState(), 0);
    const disp30s = evaluateFlybackChronoDisplay(running, 30_000);
    expect(Math.abs(disp30s.sweepSecondsRad)).toBeCloseTo(Math.PI, 5);
    expect(Math.abs(disp30s.steppedTenthSecondsRad)).toBeCloseTo(Math.PI, 5);

    const disp15m = evaluateFlybackChronoDisplay(running, 15 * 60 * 1000);
    expect(Math.abs(disp15m.subdial30MinRad)).toBeCloseTo(Math.PI, 5);
  });

  it('14. steps 1/10s precision sweep in discrete 0.1s increments', () => {
    const running = pressStartStopPusher(createInitialFlybackChronoState(), 0);
    const a = evaluateFlybackChronoDisplay(running, 1020);
    const b = evaluateFlybackChronoDisplay(running, 1080);
    const c = evaluateFlybackChronoDisplay(running, 1110);

    expect(a.steppedTenthSecondsRad).toBe(b.steppedTenthSecondsRad);
    expect(c.steppedTenthSecondsRad).not.toBe(b.steppedTenthSecondsRad);
  });
});

describe('15,000 Gauss Inverse-Cube Dipole Magnetic Field Physics', () => {
  it('15. returns 0 Gauss when magnet is inactive', () => {
    expect(computeDipoleFluxGauss(0.5, false)).toBe(0);
    expect(computeDipoleFluxGauss(5.0, false)).toBe(0);
  });

  it('16. reaches exact 15,000 Gauss peak at minimum 0.5 cm contact distance', () => {
    expect(computeDipoleFluxGauss(0.5, true)).toBe(15000);
    expect(computeDipoleFluxGauss(0.1, true)).toBe(15000); // clamped
  });

  it('17. follows strict inverse-cube dipole falloff from 0.5 cm to 15.0 cm', () => {
    const distances = [0.5, 1.0, 2.0, 3.5, 5.0, 8.0, 12.0, 15.0];
    let prevFlux = Infinity;
    for (const d of distances) {
      const flux = computeDipoleFluxGauss(d, true);
      expect(flux).toBeLessThan(prevFlux);
      prevFlux = flux;
    }
    expect(computeDipoleFluxGauss(3.5, true)).toBeGreaterThan(800);
    expect(computeDipoleFluxGauss(5.0, true)).toBeLessThan(800);
    expect(computeDipoleFluxGauss(15.0, true)).toBeLessThan(40);
  });

  it('18. magnetizes Nivarox Steel above 800 G with +18 to +62 s/d chaos and up to 2.8 ms beat error', () => {
    const justAbove = computeMagneticStressTelemetry({
      distanceCm: 3.5,
      magnetActive: true,
      hairspringMaterial: 'nivarox-steel',
    });
    const peak = computeMagneticStressTelemetry({
      distanceCm: 0.5,
      magnetActive: true,
      hairspringMaterial: 'nivarox-steel',
    });

    expect(justAbove.isMagnetized).toBe(true);
    expect(justAbove.rateShiftSecPerDay).toBeGreaterThanOrEqual(18);
    expect(justAbove.rateShiftSecPerDay).toBeLessThan(30);

    expect(peak.fluxGauss).toBe(15000);
    expect(peak.isMagnetized).toBe(true);
    expect(peak.rateShiftSecPerDay).toBeCloseTo(62.0, 1);
    expect(peak.beatErrorMs).toBeCloseTo(2.8, 2);
    expect(peak.spasmIntensity).toBeCloseTo(1.0, 2);
  });

  it('19. does not trigger Nivarox magnetization alarm below 800 G threshold', () => {
    const far = computeMagneticStressTelemetry({
      distanceCm: 10.0,
      magnetActive: true,
      hairspringMaterial: 'nivarox-steel',
    });
    expect(far.fluxGauss).toBeLessThan(800);
    expect(far.isMagnetized).toBe(false);
    expect(far.rateShiftSecPerDay).toBeLessThan(4);
  });

  it('20. proves Silicon Spiromax (Si) diamagnetic immunity up to 15,000 G (+0.2..+0.4 s/d, 0.05 ms)', () => {
    const near = computeMagneticStressTelemetry({
      distanceCm: 0.5,
      magnetActive: true,
      hairspringMaterial: 'silicon-spiromax',
    });
    const mid = computeMagneticStressTelemetry({
      distanceCm: 2.5,
      magnetActive: true,
      hairspringMaterial: 'silicon-spiromax',
    });

    expect(near.fluxGauss).toBe(15000);
    expect(near.isMagnetized).toBe(false);
    expect(near.rateShiftSecPerDay).toBeGreaterThanOrEqual(0.2);
    expect(near.rateShiftSecPerDay).toBeLessThanOrEqual(0.4);
    expect(near.beatErrorMs).toBe(BENCH_PHYSICS.siliconBeatErrorMs);
    expect(near.spasmIntensity).toBe(0);

    expect(mid.isMagnetized).toBe(false);
    expect(mid.rateShiftSecPerDay).toBeGreaterThanOrEqual(0.2);
    expect(mid.rateShiftSecPerDay).toBeLessThanOrEqual(0.4);
    expect(mid.beatErrorMs).toBe(0.05);
  });
});

describe('Live Witschi Timegrapher Bench Telemetry & Scatter Trace', () => {
  it('21. produces EMERALD_COSC passing reading at nominal power reserve with no magnet', () => {
    const t = computeBenchTimegrapherTelemetry({
      powerReserveHours: 64,
      gravityTiltDeg: 0,
      magnetActive: false,
      magnetDistanceCm: 10,
      hairspringMaterial: 'nivarox-steel',
      frequencyHz: 4.0,
    });
    expect(t.traceMode).toBe('EMERALD_COSC');
    expect(t.coscPass).toBe(true);
    expect(t.isMagnetized).toBe(false);
    expect(t.amplitudeDeg).toBeGreaterThan(280);
    expect(t.frequencyVph).toBe(28800);
  });

  it('22. enters CRIMSON_MAGNETIZED mode on Nivarox Steel at 1.0 cm with severe rate & beat error', () => {
    const t = computeBenchTimegrapherTelemetry({
      powerReserveHours: 64,
      gravityTiltDeg: 10,
      magnetActive: true,
      magnetDistanceCm: 1.0,
      hairspringMaterial: 'nivarox-steel',
    });
    expect(t.traceMode).toBe('CRIMSON_MAGNETIZED');
    expect(t.isMagnetized).toBe(true);
    expect(t.coscPass).toBe(false);
    expect(t.rateSecPerDay).toBeGreaterThan(35);
    expect(t.beatErrorMs).toBeGreaterThan(2.0);
    expect(t.spasmIntensity).toBeGreaterThan(0.7);
  });

  it('23. maintains rock-steady EMERALD_COSC on Silicon Spiromax at full 15,000 G (0.5 cm)', () => {
    const t = computeBenchTimegrapherTelemetry({
      powerReserveHours: 64,
      gravityTiltDeg: 0,
      magnetActive: true,
      magnetDistanceCm: 0.5,
      hairspringMaterial: 'silicon-spiromax',
    });
    expect(t.fluxGauss).toBe(15000);
    expect(t.traceMode).toBe('EMERALD_COSC');
    expect(t.coscPass).toBe(true);
    expect(t.isMagnetized).toBe(false);
    expect(t.rateSecPerDay).toBeGreaterThanOrEqual(0.2);
    expect(t.rateSecPerDay).toBeLessThanOrEqual(0.45);
    expect(t.beatErrorMs).toBe(0.05);
  });

  it('24. models vertical gravity tilt amplitude loss & poise offset', () => {
    const flat = computeBenchTimegrapherTelemetry({
      powerReserveHours: 60,
      gravityTiltDeg: 0,
      magnetActive: false,
      magnetDistanceCm: 15,
      hairspringMaterial: 'nivarox-steel',
    });
    const vertical = computeBenchTimegrapherTelemetry({
      powerReserveHours: 60,
      gravityTiltDeg: 90,
      magnetActive: false,
      magnetDistanceCm: 15,
      hairspringMaterial: 'nivarox-steel',
    });
    expect(vertical.amplitudeDeg).toBeLessThan(flat.amplitudeDeg);
    expect(vertical.rateSecPerDay).toBeGreaterThan(flat.rateSecPerDay);
  });

  it('25. reports HALTED mode when mainspring reserve drops to 0h', () => {
    const t = computeBenchTimegrapherTelemetry({
      powerReserveHours: 0,
      gravityTiltDeg: 0,
      magnetActive: false,
      magnetDistanceCm: 15,
      hairspringMaterial: 'nivarox-steel',
    });
    expect(t.traceMode).toBe('HALTED');
    expect(t.amplitudeDeg).toBe(0);
    expect(t.coscPass).toBe(false);
  });

  it('26. supports 5Hz (36,000 vph) high-beat calibre telemetry', () => {
    const t = computeBenchTimegrapherTelemetry({
      powerReserveHours: 55,
      maxReserveHours: 65,
      gravityTiltDeg: 0,
      magnetActive: false,
      magnetDistanceCm: 15,
      hairspringMaterial: 'silicon-spiromax',
      frequencyHz: 5.0,
    });
    expect(t.frequencyHz).toBe(5.0);
    expect(t.frequencyVph).toBe(36000);
  });

  it('27. generates tight merged emerald trace dots for Silicon Spiromax at 15,000 G', () => {
    const t = computeBenchTimegrapherTelemetry({
      powerReserveHours: 64,
      gravityTiltDeg: 0,
      magnetActive: true,
      magnetDistanceCm: 0.5,
      hairspringMaterial: 'silicon-spiromax',
    });
    const trace = generateBenchWitschiTrace(t, 48, 1.2);
    expect(trace).toHaveLength(48);

    const avgSplit =
      trace.reduce((acc, s) => acc + Math.abs(s.tockYNorm - s.tickYNorm), 0) /
      trace.length;
    const echoCount = trace.filter((s) => s.doubleBeatEchoYNorm !== null).length;

    expect(avgSplit).toBeLessThan(0.03);
    expect(echoCount).toBe(0);
  });

  it('28. generates wide chaotic scatter + double-beat echo dots for magnetized Nivarox Steel', () => {
    const t = computeBenchTimegrapherTelemetry({
      powerReserveHours: 64,
      gravityTiltDeg: 0,
      magnetActive: true,
      magnetDistanceCm: 0.5,
      hairspringMaterial: 'nivarox-steel',
    });
    const trace = generateBenchWitschiTrace(t, 48, 1.2);
    const avgSplit =
      trace.reduce((acc, s) => acc + Math.abs(s.tockYNorm - s.tickYNorm), 0) /
      trace.length;
    const avgScatter =
      trace.reduce((acc, s) => acc + s.scatterMagnitude, 0) / trace.length;
    const echoCount = trace.filter((s) => s.doubleBeatEchoYNorm !== null).length;

    expect(avgSplit).toBeGreaterThan(0.2);
    expect(avgScatter).toBeGreaterThan(0.04);
    expect(echoCount).toBeGreaterThan(10);
    for (const s of trace) {
      expect(s.tickYNorm).toBeGreaterThanOrEqual(0.06);
      expect(s.tickYNorm).toBeLessThanOrEqual(0.94);
      expect(s.tockYNorm).toBeGreaterThanOrEqual(0.06);
      expect(s.tockYNorm).toBeLessThanOrEqual(0.94);
    }
  });

  it('29. generates flat zeroed centerline trace when movement is HALTED', () => {
    const t = computeBenchTimegrapherTelemetry({
      powerReserveHours: 0,
      gravityTiltDeg: 0,
      magnetActive: false,
      magnetDistanceCm: 15,
      hairspringMaterial: 'nivarox-steel',
    });
    const trace = generateBenchWitschiTrace(t, 24, 0);
    expect(trace.every((s) => s.tickYNorm === 0.5 && s.tockYNorm === 0.5)).toBe(true);
  });
});

describe('10x Optical Watchmaker Loupe Geometry & Purity', () => {
  it('30. computes exact DPR-scaled centered source rectangle at 2.6x magnification', () => {
    const rect = computeLoupeSampleRect({
      centerXCss: 400,
      centerYCss: 300,
      stageWidthCss: 800,
      stageHeightCss: 600,
      canvasWidthPx: 1600,
      canvasHeightPx: 1200,
      loupeDiameterCss: 196,
      magnification: 2.6,
    });
    expect(rect.sw).toBeCloseTo((196 / 2.6) * 2, 2);
    expect(rect.sh).toBeCloseTo((196 / 2.6) * 2, 2);
    expect(rect.sx + rect.sw / 2).toBeCloseTo(800, 1);
    expect(rect.sy + rect.sh / 2).toBeCloseTo(600, 1);
  });

  it('31. clamps loupe sample rectangle strictly inside WebGL backing canvas edges', () => {
    const topLeft = computeLoupeSampleRect({
      centerXCss: 0,
      centerYCss: 0,
      stageWidthCss: 800,
      stageHeightCss: 600,
      canvasWidthPx: 800,
      canvasHeightPx: 600,
      loupeDiameterCss: 180,
    });
    const botRight = computeLoupeSampleRect({
      centerXCss: 800,
      centerYCss: 600,
      stageWidthCss: 800,
      stageHeightCss: 600,
      canvasWidthPx: 800,
      canvasHeightPx: 600,
      loupeDiameterCss: 180,
    });

    expect(topLeft.sx).toBe(0);
    expect(topLeft.sy).toBe(0);
    expect(botRight.sx + botRight.sw).toBeLessThanOrEqual(800);
    expect(botRight.sy + botRight.sh).toBeLessThanOrEqual(600);
  });

  it('32. contains zero UI emojis across all telemetry status badges', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const cases = [
      computeBenchTimegrapherTelemetry({
        powerReserveHours: 64,
        gravityTiltDeg: 0,
        magnetActive: true,
        magnetDistanceCm: 0.5,
        hairspringMaterial: 'nivarox-steel',
      }),
      computeBenchTimegrapherTelemetry({
        powerReserveHours: 64,
        gravityTiltDeg: 0,
        magnetActive: true,
        magnetDistanceCm: 0.5,
        hairspringMaterial: 'silicon-spiromax',
      }),
      computeBenchTimegrapherTelemetry({
        powerReserveHours: 0,
        gravityTiltDeg: 0,
        magnetActive: false,
        magnetDistanceCm: 15,
        hairspringMaterial: 'nivarox-steel',
      }),
    ];
    expect(emojiRegex.test(JSON.stringify(cases))).toBe(false);
  });
});
