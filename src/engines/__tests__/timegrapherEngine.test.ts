import { describe, expect, it } from 'vitest';
import {
  CALIBRE_ANATOMY_LAYERS,
  TIMEGRAPHER_BOUNDS,
  TIMEGRAPHER_POSITIONS,
  computeAcousticImpulseEnvelope,
  computeTimegrapherReading,
  generateTimegrapherTraceSamples,
  getCalibreAnatomyLayer,
  resolveLayerFromExplode,
} from '../timegrapherEngine';

describe('Witschi Swiss Acoustic Timegrapher Physics Engine', () => {
  const baselineInput = {
    calibreId: 't01' as const,
    regulatorOffsetSecPerDay: 0,
    beatErrorMs: 0.1,
    liftAngleDeg: 52,
    position: 'DU' as const,
    powerReserveHours: 64,
    temperatureC: 23 as const,
  };

  it('83. returns ISO 3159 COSC PASS & GENEVA SEAL MASTER at factory calibration', () => {
    const r = computeTimegrapherReading(baselineInput);
    expect(r.coscPass).toBe(true);
    expect(r.coscRatePass).toBe(true);
    expect(r.coscAmplitudePass).toBe(true);
    expect(r.coscBeatErrorPass).toBe(true);
    expect(r.gradeLabel).toBe('GENEVA SEAL MASTER');
    expect(r.amplitudeDeg).toBeGreaterThanOrEqual(270);
    expect(r.amplitudeDeg).toBeLessThanOrEqual(315);
  });

  it('84. shifts effective daily rate linearly when watchmaker adjusts hairspring regulator index', () => {
    const neutral = computeTimegrapherReading(baselineInput);
    const fast = computeTimegrapherReading({ ...baselineInput, regulatorOffsetSecPerDay: 5.0 });
    const slow = computeTimegrapherReading({ ...baselineInput, regulatorOffsetSecPerDay: -5.0 });
    expect(fast.effectiveRateSecPerDay - neutral.effectiveRateSecPerDay).toBeCloseTo(5.0, 2);
    expect(slow.effectiveRateSecPerDay - neutral.effectiveRateSecPerDay).toBeCloseTo(-5.0, 2);
  });

  it('85. clamps regulator index strictly to [-15.0, +15.0] s/d bounds', () => {
    const high = computeTimegrapherReading({ ...baselineInput, regulatorOffsetSecPerDay: 42 });
    const low = computeTimegrapherReading({ ...baselineInput, regulatorOffsetSecPerDay: -99 });
    expect(high.regulatorOffsetSecPerDay).toBe(TIMEGRAPHER_BOUNDS.regulatorMax);
    expect(low.regulatorOffsetSecPerDay).toBe(TIMEGRAPHER_BOUNDS.regulatorMin);
  });

  it('86. fails ISO 3159 COSC rate check when regulated above +6.0 s/d or below -4.0 s/d', () => {
    const tooFast = computeTimegrapherReading({ ...baselineInput, regulatorOffsetSecPerDay: 8.0 });
    const tooSlow = computeTimegrapherReading({ ...baselineInput, regulatorOffsetSecPerDay: -8.0 });
    expect(tooFast.effectiveRateSecPerDay).toBeGreaterThan(6.0);
    expect(tooFast.coscRatePass).toBe(false);
    expect(tooFast.coscPass).toBe(false);
    expect(tooFast.gradeLabel).toBe('NEEDS REGULATION');

    expect(tooSlow.effectiveRateSecPerDay).toBeLessThan(-4.0);
    expect(tooSlow.coscRatePass).toBe(false);
    expect(tooSlow.coscPass).toBe(false);
  });

  it('87. passes COSC Chronometer (not Geneva Seal) when rate is +4.5 s/d inside ISO 3159', () => {
    const r = computeTimegrapherReading({ ...baselineInput, regulatorOffsetSecPerDay: 3.1 });
    expect(r.effectiveRateSecPerDay).toBeGreaterThan(3.0);
    expect(r.effectiveRateSecPerDay).toBeLessThanOrEqual(6.0);
    expect(r.coscPass).toBe(true);
    expect(r.gradeLabel).toBe('COSC CHRONOMETER');
  });

  it('88. clamps beat error strictly to [0.0, 0.8] ms and fails COSC above 0.6 ms', () => {
    const ok = computeTimegrapherReading({ ...baselineInput, beatErrorMs: 0.4 });
    const fail = computeTimegrapherReading({ ...baselineInput, beatErrorMs: 0.75 });
    const over = computeTimegrapherReading({ ...baselineInput, beatErrorMs: 2.5 });
    const under = computeTimegrapherReading({ ...baselineInput, beatErrorMs: -0.5 });

    expect(ok.coscBeatErrorPass).toBe(true);
    expect(fail.coscBeatErrorPass).toBe(false);
    expect(fail.coscPass).toBe(false);
    expect(over.beatErrorMs).toBe(0.8);
    expect(under.beatErrorMs).toBe(0.0);
  });

  it('89. scales parallel tick/tock trace separation linearly with beat error', () => {
    const zero = computeTimegrapherReading({ ...baselineInput, beatErrorMs: 0.0 });
    const mid = computeTimegrapherReading({ ...baselineInput, beatErrorMs: 0.4 });
    const max = computeTimegrapherReading({ ...baselineInput, beatErrorMs: 0.8 });
    expect(zero.lineSeparationPx).toBe(0);
    expect(mid.lineSeparationPx).toBeGreaterThan(0);
    expect(max.lineSeparationPx).toBeCloseTo(mid.lineSeparationPx * 2, 2);
  });

  it('90. adjusts calculated amplitude smoothly with lift angle across [48°, 55°]', () => {
    const lowLift = computeTimegrapherReading({ ...baselineInput, liftAngleDeg: 48, powerReserveHours: 48 });
    const nomLift = computeTimegrapherReading({ ...baselineInput, liftAngleDeg: 52, powerReserveHours: 48 });
    const highLift = computeTimegrapherReading({ ...baselineInput, liftAngleDeg: 55, powerReserveHours: 48 });
    expect(lowLift.amplitudeDeg).toBeLessThan(nomLift.amplitudeDeg);
    expect(highLift.amplitudeDeg).toBeGreaterThan(nomLift.amplitudeDeg);
    expect(highLift.amplitudeDeg).toBeLessThanOrEqual(315);
  });

  it('91. clamps lift angle inputs outside [48°, 55°]', () => {
    const low = computeTimegrapherReading({ ...baselineInput, liftAngleDeg: 30 });
    const high = computeTimegrapherReading({ ...baselineInput, liftAngleDeg: 70 });
    expect(low.liftAngleDeg).toBe(48);
    expect(high.liftAngleDeg).toBe(55);
  });

  it('92. models positional gravity amplitude drop in vertical positions (CD & H6) vs Dial Up (DU)', () => {
    const du = computeTimegrapherReading({ ...baselineInput, position: 'DU' });
    const cd = computeTimegrapherReading({ ...baselineInput, position: 'CD' });
    const h6 = computeTimegrapherReading({ ...baselineInput, position: 'H6' });
    expect(cd.amplitudeDeg).toBeLessThan(du.amplitudeDeg);
    expect(h6.amplitudeDeg).toBeLessThan(du.amplitudeDeg);
    expect(cd.effectiveRateSecPerDay).not.toBe(h6.effectiveRateSecPerDay);
  });

  it('93. exposes all 3 watchmaker bench positions (DU, CD, H6) cleanly', () => {
    expect(TIMEGRAPHER_POSITIONS.map((p) => p.id)).toEqual(['DU', 'CD', 'H6']);
  });

  it('94. fails COSC amplitude check when mainspring power reserve is exhausted (0h)', () => {
    const empty = computeTimegrapherReading({ ...baselineInput, powerReserveHours: 0 });
    expect(empty.amplitudeDeg).toBe(0);
    expect(empty.coscAmplitudePass).toBe(false);
    expect(empty.coscPass).toBe(false);
  });

  it('95. computes exact beat period: 125.0 ms at 4Hz (28,800 vph) and 100.0 ms at 5Hz (36,000 vph)', () => {
    const t01 = computeTimegrapherReading({ ...baselineInput, calibreId: 't01' });
    const ratt = computeTimegrapherReading({ ...baselineInput, calibreId: 'rattrapante' });
    expect(t01.frequencyVph).toBe(28800);
    expect(t01.beatPeriodMs).toBe(125);
    expect(ratt.frequencyVph).toBe(36000);
    expect(ratt.beatPeriodMs).toBe(100);
  });

  it('96. reflects thermal chamber shift between 8°C cold and 38°C tropical chambers', () => {
    const cold = computeTimegrapherReading({ ...baselineInput, temperatureC: 8 });
    const warm = computeTimegrapherReading({ ...baselineInput, temperatureC: 38 });
    expect(warm.effectiveRateSecPerDay).toBeGreaterThan(cold.effectiveRateSecPerDay);
  });

  it('97. slopes Witschi dot-trace upward (decreasing canvas Y) when effective rate is fast (+10 s/d)', () => {
    const fast = computeTimegrapherReading({ ...baselineInput, regulatorOffsetSecPerDay: 10 });
    const samples = generateTimegrapherTraceSamples(fast, 40, 0);
    expect(samples).toHaveLength(40);
    expect(samples[samples.length - 1].tickYNorm).toBeLessThan(samples[0].tickYNorm);
    expect(fast.slopePxPerSec).toBeGreaterThan(0);
  });

  it('98. slopes Witschi dot-trace downward (increasing canvas Y) when effective rate is slow (-10 s/d)', () => {
    const slow = computeTimegrapherReading({ ...baselineInput, regulatorOffsetSecPerDay: -10 });
    const samples = generateTimegrapherTraceSamples(slow, 40, 0);
    expect(samples[samples.length - 1].tickYNorm).toBeGreaterThan(samples[0].tickYNorm);
    expect(slow.slopePxPerSec).toBeLessThan(0);
  });

  it('99. merges tick and tock trace lines at 0.0 ms beat error and separates them at 0.8 ms', () => {
    const clean = computeTimegrapherReading({ ...baselineInput, beatErrorMs: 0.0 });
    const split = computeTimegrapherReading({ ...baselineInput, beatErrorMs: 0.8 });
    const cleanSamples = generateTimegrapherTraceSamples(clean, 24, 1.0);
    const splitSamples = generateTimegrapherTraceSamples(split, 24, 1.0);

    const avgGapClean =
      cleanSamples.reduce((acc, s) => acc + Math.abs(s.tockYNorm - s.tickYNorm), 0) /
      cleanSamples.length;
    const avgGapSplit =
      splitSamples.reduce((acc, s) => acc + Math.abs(s.tockYNorm - s.tickYNorm), 0) /
      splitSamples.length;

    expect(avgGapClean).toBeCloseTo(0, 5);
    expect(avgGapSplit).toBeGreaterThan(0.2);
  });

  it('100. keeps all trace coordinates strictly inside [0.06, 0.94] canvas safe bounds', () => {
    const extreme = computeTimegrapherReading({
      ...baselineInput,
      regulatorOffsetSecPerDay: 15,
      beatErrorMs: 0.8,
    });
    const samples = generateTimegrapherTraceSamples(extreme, 64, 2.5);
    for (const s of samples) {
      expect(s.tickYNorm).toBeGreaterThanOrEqual(0.06);
      expect(s.tickYNorm).toBeLessThanOrEqual(0.94);
      expect(s.tockYNorm).toBeGreaterThanOrEqual(0.06);
      expect(s.tockYNorm).toBeLessThanOrEqual(0.94);
    }
  });

  it('101. produces silent acoustic impulse envelope at 0° amplitude and strong energy at pallet impulse peak', () => {
    expect(computeAcousticImpulseEnvelope(0.24, 0)).toBe(0);
    const quietZone = Math.abs(computeAcousticImpulseEnvelope(0.8, 295));
    const impulsePeak = Math.max(
      Math.abs(computeAcousticImpulseEnvelope(0.235, 295)),
      Math.abs(computeAcousticImpulseEnvelope(0.242, 295)),
      Math.abs(computeAcousticImpulseEnvelope(0.248, 295)),
    );
    expect(impulsePeak).toBeGreaterThan(0.4);
    expect(quietZone).toBeLessThan(0.02);
  });

  it('102. defines all 7 Exploded Calibre Anatomy Plates from 01 Mainplate through 07 Sapphire Crystal', () => {
    expect(CALIBRE_ANATOMY_LAYERS).toHaveLength(7);
    expect(CALIBRE_ANATOMY_LAYERS[0].shortLabelEn).toBe('01 Mainplate');
    expect(CALIBRE_ANATOMY_LAYERS[6].shortLabelEn).toBe('07 Sapphire Crystal');
    for (let i = 1; i < CALIBRE_ANATOMY_LAYERS.length; i += 1) {
      expect(CALIBRE_ANATOMY_LAYERS[i].explodeTarget).toBeGreaterThan(
        CALIBRE_ANATOMY_LAYERS[i - 1].explodeTarget,
      );
    }
  });

  it('103. specifies authentic Geneva Seal metallurgy including 0.29g Grade-5 Titanium Tourbillon Cage', () => {
    const tourbillon = getCalibreAnatomyLayer(3);
    expect(tourbillon.code).toBe('03');
    expect(tourbillon.metallurgyEn).toContain('0.29g');
    expect(tourbillon.metallurgyEn).toContain('Grade-5 Titanium');
    expect(tourbillon.hallmarkFinishEn).toContain('Anglage 45°');
  });

  it('104. specifies Côtes de Genève finish on Gear Train and Openworked Skeleton Dial layers', () => {
    const gear = getCalibreAnatomyLayer(2);
    const dial = getCalibreAnatomyLayer(4);
    expect(gear.hallmarkFinishEn).toContain('Côtes de Genève');
    expect(dial.hallmarkFinishEn).toContain('Côtes de Genève');
  });

  it('105. resolves closest exploded anatomy layer cleanly from continuous slider progress [0..1]', () => {
    expect(resolveLayerFromExplode(0.2).layerNumber).toBe(1);
    expect(resolveLayerFromExplode(0.52).layerNumber).toBe(3);
    expect(resolveLayerFromExplode(1.0).layerNumber).toBe(7);
    expect(getCalibreAnatomyLayer(99).layerNumber).toBe(1);
  });

  it('106. contains zero UI emojis across all 7 Calibre Anatomy Plate labels and descriptions', () => {
    const serialized = JSON.stringify(CALIBRE_ANATOMY_LAYERS);
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    expect(emojiRegex.test(serialized)).toBe(false);
  });
});
