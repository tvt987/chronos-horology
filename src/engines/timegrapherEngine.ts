import { getCalibreById } from '../data/horologyCatalog';
import type {
  CalibreAnatomyLayer,
  TimegrapherInput,
  TimegrapherPosition,
  TimegrapherReading,
  TimegrapherTraceSample,
} from '../types/horology';
import { clamp, computeBalanceAmplitudeDeg, roundHalfAway } from './horologyEngine';

export const TIMEGRAPHER_BOUNDS = {
  regulatorMin: -15.0,
  regulatorMax: 15.0,
  beatErrorMin: 0.0,
  beatErrorMax: 0.8,
  liftAngleMin: 48,
  liftAngleMax: 55,
  nominalLiftAngleDeg: 52,
  coscRateMin: -4.0,
  coscRateMax: 6.0,
  coscAmplitudeMin: 240,
  coscAmplitudeMax: 315,
  coscBeatErrorMax: 0.6,
} as const;

export const TIMEGRAPHER_POSITIONS: ReadonlyArray<{
  id: TimegrapherPosition;
  labelEn: string;
  labelVi: string;
  orientation: 'horizontal' | 'vertical';
  poiseOffsetSecPerDay: number;
  verticalAmpPenaltyDeg: number;
}> = [
  {
    id: 'DU',
    labelEn: 'Dial Up (DU)',
    labelVi: 'Mặt Ngửa (DU)',
    orientation: 'horizontal',
    poiseOffsetSecPerDay: 0.18,
    verticalAmpPenaltyDeg: 0,
  },
  {
    id: 'CD',
    labelEn: 'Crown Down (CD)',
    labelVi: 'Núm Dưới (CD)',
    orientation: 'vertical',
    poiseOffsetSecPerDay: 0.55,
    verticalAmpPenaltyDeg: 10,
  },
  {
    id: 'H6',
    labelEn: '6H Up (6H)',
    labelVi: 'Hướng 6 Giờ (6H)',
    orientation: 'vertical',
    poiseOffsetSecPerDay: -0.42,
    verticalAmpPenaltyDeg: 8,
  },
] as const;

export const CALIBRE_ANATOMY_LAYERS: ReadonlyArray<CalibreAnatomyLayer> = [
  {
    layerNumber: 1,
    code: '01',
    nameEn: '01 Mainplate & Case Architecture',
    nameVi: '01 Đế Máy Mainplate & Khung Vỏ',
    shortLabelEn: '01 Mainplate',
    shortLabelVi: '01 Khung M\u00e1y',
    explodeTarget: 0.22,
    hallmarkFinishEn: 'Circular Perlage • Hand-Beveled 45° Anglage',
    hallmarkFinishVi: 'Vân Tròn Perlage • Vát Cạnh 45° Thủ Công',
    metallurgyEn: 'Maillechort Rhodium Plate • 12 Synthetic Ruby Chatons',
    metallurgyVi: 'Đế Maillechort Mạ Rhodium • 12 Chân Kính Ruby',
    toleranceSpec: '±0.003 mm',
  },
  {
    layerNumber: 2,
    code: '02',
    nameEn: '02 Gear Train & Twin Barrel',
    nameVi: '02 Hệ Bánh Răng & Ổ Cót Kép',
    shortLabelEn: '02 Gear Train',
    shortLabelVi: '02 Bánh Răng',
    explodeTarget: 0.36,
    hallmarkFinishEn: 'Côtes de Genève Stripes • Mirror-Polished Pinion Leaves',
    hallmarkFinishVi: 'Vân Côtes de Genève • Đánh Bóng Gương Trục Nhông',
    metallurgyEn: 'Nivaflex Mainspring • 7.5:1 & 8:1 Involute Wheels',
    metallurgyVi: 'Dây Cót Nivaflex • Bánh Răng Thân Khai 7.5:1 & 8:1',
    toleranceSpec: '±0.002 mm',
  },
  {
    layerNumber: 3,
    code: '03',
    nameEn: '03 Flying Tourbillon Cage',
    nameVi: '03 Lồng Flying Tourbillon Bay',
    shortLabelEn: '03 Tourbillon',
    shortLabelVi: '03 Tourbillon',
    explodeTarget: 0.52,
    hallmarkFinishEn: 'Black-Polished Upper Bridge • Anglage 45° Interior Angles',
    hallmarkFinishVi: 'Đánh Bóng Đen Gương • Góc Trong Anglage 45°',
    metallurgyEn: 'Grade-5 Titanium Cage (Mass 0.29g) • 42 Ruby Jewels • Breguet Overcoil',
    metallurgyVi: 'Lồng Titanium Cấp 5 (Khối lượng 0.29g) • 42 Chân Kính Ruby',
    toleranceSpec: '0.29g / 60s',
  },
  {
    layerNumber: 4,
    code: '04',
    nameEn: '04 Openworked Skeleton Dial',
    nameVi: '04 Mặt Số Lộ Cơ Skeleton',
    shortLabelEn: '04 Skeleton Dial',
    shortLabelVi: '04 Mặt Lộ Cơ',
    explodeTarget: 0.66,
    hallmarkFinishEn: 'Côtes de Genève Openworked Bridges • Satin Chapter Ring',
    hallmarkFinishVi: 'Cầu Lộ Cơ Côtes de Genève • Vòng Chia Phút Chải Xước',
    metallurgyEn: 'Applied 18K Gold Indices • Swiss Super-LumiNova BGW9',
    metallurgyVi: 'Cọc Số Vàng 18K • Dạ Quang Super-LumiNova BGW9',
    toleranceSpec: '±0.005 mm',
  },
  {
    layerNumber: 5,
    code: '05',
    nameEn: '05 Dauphine Hands & Chrono Sweep',
    nameVi: '05 Bộ Kim Dauphine & Kim Bấm Giờ',
    shortLabelEn: '05 Hands Set',
    shortLabelVi: '05 Bộ Kim',
    explodeTarget: 0.78,
    hallmarkFinishEn: 'Diamond-Cut Faceted Bevels • Counterpoised Sweep',
    hallmarkFinishVi: 'Cắt Kim Cương Đa Diện • Đối Trọng Cân Bằng Động',
    metallurgyEn: '18K Faceted Dauphine • Heat-Lacquered Ruby Chrono Hand',
    metallurgyVi: 'Kim Dauphine Vàng 18K • Kim Bấm Giờ Sơn Đỏ Ruby',
    toleranceSpec: '0.012g Balance',
  },
  {
    layerNumber: 6,
    code: '06',
    nameEn: '06 Octagonal Architectural Bezel',
    nameVi: '06 Vành Bezel Bát Giác Chế Tác',
    shortLabelEn: '06 Octa Bezel',
    shortLabelVi: '06 Vành Bezel',
    explodeTarget: 0.90,
    hallmarkFinishEn: 'Linear Satin Brushing • 45° Mirror Chamfered Flanks',
    hallmarkFinishVi: 'Chải Xước Tuyến Tính • Vát Bóng Gương 45°',
    metallurgyEn: '8 Spline-Aligned Grade-5 Titanium Torx Screws',
    metallurgyVi: '8 Ốc Vít Titanium Cấp 5 Căn Thẳng Hướng Tâm',
    toleranceSpec: '50m Gasket',
  },
  {
    layerNumber: 7,
    code: '07',
    nameEn: '07 Box-Domed Sapphire Crystal',
    nameVi: '07 Kính Sapphire Nguyên Khối',
    shortLabelEn: '07 Sapphire Crystal',
    shortLabelVi: '07 Kính Sapphire',
    explodeTarget: 1.0,
    hallmarkFinishEn: 'Optical Diamond Lapping • Dual-Side Anti-Reflective Coat',
    hallmarkFinishVi: 'Mài Quang Học Kim Cương • Phủ Chống Lóa 2 Mặt',
    metallurgyEn: 'Synthetic Corundum (Al2O3) • Hardness 9 Mohs / 2,000 HV',
    metallurgyVi: 'Corundum Tổng Hợp (Al2O3) • Độ Cứng 9 Mohs / 2,000 HV',
    toleranceSpec: '99.4% Clarity',
  },
] as const;

export function getCalibreAnatomyLayer(layerNumber: number): CalibreAnatomyLayer {
  return (
    CALIBRE_ANATOMY_LAYERS.find((layer) => layer.layerNumber === layerNumber) ??
    CALIBRE_ANATOMY_LAYERS[0]
  );
}

export function resolveLayerFromExplode(explodeProgress: number): CalibreAnatomyLayer {
  const clamped = clamp(explodeProgress, 0, 1);
  let best = CALIBRE_ANATOMY_LAYERS[0];
  let bestDist = Math.abs(clamped - best.explodeTarget);
  for (const layer of CALIBRE_ANATOMY_LAYERS) {
    const dist = Math.abs(clamped - layer.explodeTarget);
    if (dist < bestDist) {
      best = layer;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * Evaluates live Witschi-style Swiss acoustic timegrapher telemetry for the active calibre,
 * hairspring regulator index, beat error, lift angle, testing position, barrel reserve, and thermal chamber.
 */
export function computeTimegrapherReading(input: TimegrapherInput): TimegrapherReading {
  const calibre = getCalibreById(input.calibreId);
  const posMeta =
    TIMEGRAPHER_POSITIONS.find((p) => p.id === input.position) ?? TIMEGRAPHER_POSITIONS[0];

  const regulatorOffset = roundHalfAway(
    clamp(
      input.regulatorOffsetSecPerDay,
      TIMEGRAPHER_BOUNDS.regulatorMin,
      TIMEGRAPHER_BOUNDS.regulatorMax,
    ),
    2,
  );
  const beatErrorMs = roundHalfAway(
    clamp(
      input.beatErrorMs,
      TIMEGRAPHER_BOUNDS.beatErrorMin,
      TIMEGRAPHER_BOUNDS.beatErrorMax,
    ),
    2,
  );
  const liftAngleDeg = roundHalfAway(
    clamp(
      input.liftAngleDeg,
      TIMEGRAPHER_BOUNDS.liftAngleMin,
      TIMEGRAPHER_BOUNDS.liftAngleMax,
    ),
    1,
  );

  const clampedReserve = clamp(input.powerReserveHours, 0, calibre.powerReserveHours);
  const reserveRatio = clampedReserve / calibre.powerReserveHours;

  // Base mechanical amplitude coupled to mainspring barrel torque & orientation
  const baseAmp = computeBalanceAmplitudeDeg(calibre.id, reserveRatio, posMeta.orientation);

  // Lift angle acoustic calibration: each +1 deg lift angle changes calculated amplitude by ~3.6 deg
  const liftCorrectionDeg = (liftAngleDeg - TIMEGRAPHER_BOUNDS.nominalLiftAngleDeg) * 3.6;
  // Beat error slightly degrades effective energy transfer to impulse jewel
  const beatErrorAmpLoss = beatErrorMs * 4.5;
  const rawAmp =
    reserveRatio <= 0.005
      ? 0
      : baseAmp + liftCorrectionDeg - beatErrorAmpLoss - (posMeta.orientation === 'vertical' ? posMeta.verticalAmpPenaltyDeg * 0.25 : 0);
  const amplitudeDeg = roundHalfAway(clamp(rawAmp, 0, 315), 1);

  // Rate contributions: calibre baseline + watchmaker regulator index + positional poise + thermal drift + isochronism
  const thermalCoeff = calibre.id === 'rattrapante' ? 0.032 : 0.048;
  const thermalDelta = (input.temperatureC - 23) * thermalCoeff;
  const poiseScale = calibre.hasTourbillon ? 0.45 : 1.4;
  const poiseDelta = posMeta.poiseOffsetSecPerDay * poiseScale;
  const isochronismShift =
    reserveRatio <= 0.005
      ? -18.0
      : amplitudeDeg < 240
        ? -((240 - amplitudeDeg) * 0.075)
        : (reserveRatio - 0.65) * 0.75;

  const effectiveRateSecPerDay = roundHalfAway(
    calibre.baseRateSecPerDay +
      regulatorOffset +
      poiseDelta +
      thermalDelta +
      isochronismShift,
    2,
  );

  const beatPeriodMs = roundHalfAway(1000 / (calibre.frequencyHz * 2), 1);

  // Witschi dot-trace visual kinematics:
  // Positive rate (+s/d) slopes upward left-to-right; negative rate (-s/d) slopes downward
  const slopePxPerSec = roundHalfAway(effectiveRateSecPerDay * 1.45, 2);
  // Parallel dual-line spacing directly proportional to beat error (0.0 ms = merged single line)
  const lineSeparationPx = roundHalfAway(beatErrorMs * 24, 2);

  const coscRatePass =
    effectiveRateSecPerDay >= TIMEGRAPHER_BOUNDS.coscRateMin &&
    effectiveRateSecPerDay <= TIMEGRAPHER_BOUNDS.coscRateMax;
  const coscAmplitudePass =
    amplitudeDeg >= TIMEGRAPHER_BOUNDS.coscAmplitudeMin &&
    amplitudeDeg <= TIMEGRAPHER_BOUNDS.coscAmplitudeMax;
  const coscBeatErrorPass = beatErrorMs <= TIMEGRAPHER_BOUNDS.coscBeatErrorMax;
  const coscPass = coscRatePass && coscAmplitudePass && coscBeatErrorPass;

  let gradeLabel: TimegrapherReading['gradeLabel'] = 'NEEDS REGULATION';
  if (
    coscPass &&
    effectiveRateSecPerDay >= -2.0 &&
    effectiveRateSecPerDay <= 3.0 &&
    beatErrorMs <= 0.2 &&
    amplitudeDeg >= 270
  ) {
    gradeLabel = 'GENEVA SEAL MASTER';
  } else if (coscPass) {
    gradeLabel = 'COSC CHRONOMETER';
  }

  return {
    calibreCode: calibre.code,
    position: posMeta.id,
    positionLabelEn: posMeta.labelEn,
    positionLabelVi: posMeta.labelVi,
    frequencyVph: calibre.frequencyVph,
    frequencyHz: calibre.frequencyHz,
    beatPeriodMs,
    regulatorOffsetSecPerDay: Number(regulatorOffset.toFixed(2)),
    effectiveRateSecPerDay,
    amplitudeDeg,
    beatErrorMs,
    liftAngleDeg,
    slopePxPerSec,
    lineSeparationPx,
    coscRatePass,
    coscAmplitudePass,
    coscBeatErrorPass,
    coscPass,
    gradeLabel,
  };
}

/**
 * Generates deterministic Witschi dot-trace upper (tick) & lower (tock) impulse coordinates
 * in normalized canvas space [0..1] (y=0 top, y=1 bottom; positive rate climbs toward y=0).
 */
export function generateTimegrapherTraceSamples(
  reading: TimegrapherReading,
  sampleCount = 64,
  phaseSec = 0,
): TimegrapherTraceSample[] {
  const count = Math.max(4, Math.round(sampleCount));
  const samples: TimegrapherTraceSample[] = [];

  // Map rate (-15..+15 s/d) to normalized vertical drift across the full chart width
  const rateSlopeNorm = clamp(reading.effectiveRateSecPerDay / 26, -0.42, 0.42);
  // Half-separation between upper tick line and lower tock line based on beat error (0..0.8 ms)
  const halfSepNorm = (reading.beatErrorMs / TIMEGRAPHER_BOUNDS.beatErrorMax) * 0.14;
  // Micro-jitter increases slightly at low amplitude or higher beat error
  const jitterAmp = reading.amplitudeDeg < 240 ? 0.016 : 0.0045 + reading.beatErrorMs * 0.004;

  for (let i = 0; i < count; i += 1) {
    const xNorm = i / (count - 1);
    const centeredX = xNorm - 0.5;
    // Subtle deterministic acoustic micro-variation scrolling smoothly with phaseSec
    const waveA = Math.sin((i * 0.72) + phaseSec * reading.frequencyHz * 2.2);
    const waveB = Math.cos((i * 1.37) - phaseSec * 3.1);
    const jitterNorm = (waveA * 0.65 + waveB * 0.35) * jitterAmp;

    // Positive rate slopes UP (smaller y in canvas coordinates) as x increases
    const centerLineY = 0.5 - centeredX * rateSlopeNorm + jitterNorm;
    const tickYNorm = clamp(centerLineY - halfSepNorm, 0.06, 0.94);
    const tockYNorm = clamp(centerLineY + halfSepNorm, 0.06, 0.94);

    samples.push({
      index: i,
      xNorm,
      tickYNorm,
      tockYNorm,
      jitterNorm,
    });
  }

  return samples;
}

export const WITSCHI_IMPULSE_MARKERS = {
  unlockingPhase: 0.14,
  palletImpulsePhase: 0.24,
  escapeDropPhase: 0.36,
  unlockingGain: 0.58,
  palletImpulseGain: 1.0,
  escapeDropGain: 0.42,
} as const;

/**
 * Evaluates pure Gaussian 3-peak Swiss lever envelope magnitude (without carrier sign flip)
 * for direct peak verification at 0.14 (Unlocking), 0.24 (Pallet Impulse), and 0.36 (Escape Drop).
 */
export function computeAcousticImpulseMagnitude(
  beatPhaseNorm: number,
  amplitudeDeg: number,
): number {
  if (amplitudeDeg <= 1) return 0;
  const p = ((beatPhaseNorm % 1) + 1) % 1;
  const ampScale = clamp(amplitudeDeg / 300, 0.2, 1.1);

  const gaussian = (center: number, width: number, height: number) => {
    const d = (p - center) / width;
    return height * Math.exp(-0.5 * d * d);
  };

  const unlock = gaussian(WITSCHI_IMPULSE_MARKERS.unlockingPhase, 0.016, WITSCHI_IMPULSE_MARKERS.unlockingGain);
  const impulse = gaussian(WITSCHI_IMPULSE_MARKERS.palletImpulsePhase, 0.022, WITSCHI_IMPULSE_MARKERS.palletImpulseGain);
  const drop = gaussian(WITSCHI_IMPULSE_MARKERS.escapeDropPhase, 0.018, WITSCHI_IMPULSE_MARKERS.escapeDropGain);

  return Number(((unlock + impulse + drop) * ampScale).toFixed(4));
}

/**
 * Models the 3-peak Swiss lever acoustic impulse signature within a single beat window [0..1]:
 * (1) Unlocking click at 0.14, (2) Pallet impulse at 0.24, (3) Escape-tooth drop at 0.36.
 */
export function computeAcousticImpulseEnvelope(
  beatPhaseNorm: number,
  amplitudeDeg: number,
): number {
  if (amplitudeDeg <= 1) return 0;
  const p = ((beatPhaseNorm % 1) + 1) % 1;
  const ampScale = clamp(amplitudeDeg / 300, 0.2, 1.1);

  const gaussian = (center: number, width: number, height: number) => {
    const d = (p - center) / width;
    return height * Math.exp(-0.5 * d * d);
  };

  const unlock = gaussian(WITSCHI_IMPULSE_MARKERS.unlockingPhase, 0.016, WITSCHI_IMPULSE_MARKERS.unlockingGain);
  const impulse = gaussian(WITSCHI_IMPULSE_MARKERS.palletImpulsePhase, 0.022, WITSCHI_IMPULSE_MARKERS.palletImpulseGain);
  const drop = gaussian(WITSCHI_IMPULSE_MARKERS.escapeDropPhase, 0.018, WITSCHI_IMPULSE_MARKERS.escapeDropGain);
  const carrier = Math.sin(p * Math.PI * 52);

  return Number(((unlock + impulse + drop) * ampScale * carrier).toFixed(4));
}
