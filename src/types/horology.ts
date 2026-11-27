export type Language = 'en' | 'vi';
export type ThemeMode = 'dark' | 'light';
export type Currency = 'VND' | 'USD';

export type CalibreId = 't01' | 'rattrapante' | 'perpetual';
export type CaseMetalId = 'rose-gold' | 'titanium' | 'forged-carbon' | 'platinum';
export type DialFinishId = 'obsidian' | 'geneva' | 'midnight' | 'champagne';
export type StrapId = 'alligator' | 'fkm-rubber' | 'ti-bracelet' | 'alcantara';

export type CameraPresetId =
  | 'hero'
  | 'tourbillon'
  | 'crown'
  | 'caseback'
  | 'exploded'
  | 'lume'
  | 'flatlay';

export type TimeWarpSpeed = 1 | 60 | 3600;

export type CoscPositionId = 'DU' | 'DD' | 'CD' | 'CL' | 'CU' | 'CR';
export type ThermalChamberC = 8 | 23 | 38;

export type SettlementMode = 'enterprise-license' | 'collector-deposit';

export interface CalibreSpec {
  id: CalibreId;
  code: string;
  name: string;
  subtitleEn: string;
  subtitleVi: string;
  basePriceVnd: number;
  frequencyVph: number;
  frequencyHz: number;
  powerReserveHours: number;
  jewels: number;
  components: number;
  diameterMm: number;
  thicknessMm: number;
  waterResistanceM: number;
  escapementTypeEn: string;
  escapementTypeVi: string;
  hasTourbillon: boolean;
  hasSplitChronograph: boolean;
  hasPerpetualCalendar: boolean;
  nominalTorqueNmm: number;
  nominalAmplitudeDeg: number;
  baseRateSecPerDay: number;
  baseBeatErrorMs: number;
}

export interface CaseMetalOption {
  id: CaseMetalId;
  nameEn: string;
  nameVi: string;
  alloySpec: string;
  priceDeltaVnd: number;
  hex: string;
  bezelHex: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  isForgedCarbon?: boolean;
}

export interface DialFinishOption {
  id: DialFinishId;
  nameEn: string;
  nameVi: string;
  finishNoteEn: string;
  finishNoteVi: string;
  priceDeltaVnd: number;
  bridgeHex: string;
  plateHex: string;
  accentHex: string;
  lumeHex: string;
  bluedScrews: boolean;
}

export interface StrapOption {
  id: StrapId;
  nameEn: string;
  nameVi: string;
  materialNoteEn: string;
  materialNoteVi: string;
  priceDeltaVnd: number;
  hex: string;
  stitchHex: string;
  claspType: 'deployant' | 'folding' | 'tang';
  style: 'alligator' | 'rubber' | 'bracelet' | 'alcantara';
}

export interface WatchConfiguration {
  calibreId: CalibreId;
  caseMetalId: CaseMetalId;
  dialFinishId: DialFinishId;
  strapId: StrapId;
  engraving: string;
  serialNumber: string;
}

export interface ChronographLap {
  lapNumber: number;
  cumulativeMs: number;
  splitMs: number;
  tachymeterKmh: number | null;
}

export interface MovementAngles {
  tourbillonCageRad: number;
  balanceWheelRad: number;
  hairspringScale: number;
  escapeWheelRad: number;
  fourthWheelRad: number;
  thirdWheelRad: number;
  centerWheelRad: number;
  mainspringBarrelRad: number;
  hourHandRad: number;
  minuteHandRad: number;
  smallSecondsRad: number;
  chronoSecondsRad: number;
  chronoMinutesRad: number;
  powerReserveNeedleRad: number;
}

export interface BarrelTorquePoint {
  hoursElapsed: number;
  powerReserveHours: number;
  powerReservePct: number;
  torqueNmm: number;
  torqueRatio: number;
  amplitudeDeg: number;
  rateSecPerDay: number;
}

export interface CoscPositionResult {
  id: CoscPositionId;
  labelEn: string;
  labelVi: string;
  orientation: 'horizontal' | 'vertical';
  rateSecPerDay: number;
  amplitudeDeg: number;
  beatErrorMs: number;
  withinTolerance: boolean;
}

export interface CoscAuditReport {
  calibreCode: string;
  temperatureC: ThermalChamberC;
  powerReserveHours: number;
  powerReservePct: number;
  positions: CoscPositionResult[];
  meanDailyRate: number;
  meanVariation: number;
  greatestVariation: number;
  verticalHorizontalDiff: number;
  thermalDriftPerC: number;
  averageAmplitudeDeg: number;
  beatErrorMs: number;
  coscCertified: boolean;
  checks: {
    meanRatePass: boolean;
    meanVariationPass: boolean;
    greatestVariationPass: boolean;
    vhDiffPass: boolean;
    thermalPass: boolean;
  };
}

export interface VaultBuild {
  id: string;
  savedAtIso: string;
  config: WatchConfiguration;
  totalPriceVnd: number;
  totalPriceUsd: number;
  coscMeanRate: number;
  coscCertified: boolean;
}

export interface PriceBreakdown {
  baseVnd: number;
  caseDeltaVnd: number;
  dialDeltaVnd: number;
  strapDeltaVnd: number;
  engravingFeeVnd: number;
  totalVnd: number;
  totalUsd: number;
  collectorDepositVnd: number;
  enterpriseLicenseVnd: number;
}

export type TimegrapherPosition = 'DU' | 'CD' | 'H6';

export interface TimegrapherInput {
  calibreId: CalibreId;
  regulatorOffsetSecPerDay: number;
  beatErrorMs: number;
  liftAngleDeg: number;
  position: TimegrapherPosition;
  powerReserveHours: number;
  temperatureC: ThermalChamberC;
}

export interface TimegrapherReading {
  calibreCode: string;
  position: TimegrapherPosition;
  positionLabelEn: string;
  positionLabelVi: string;
  frequencyVph: number;
  frequencyHz: number;
  beatPeriodMs: number;
  regulatorOffsetSecPerDay: number;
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
  gradeLabel: 'GENEVA SEAL MASTER' | 'COSC CHRONOMETER' | 'NEEDS REGULATION';
}

export interface TimegrapherTraceSample {
  index: number;
  xNorm: number;
  tickYNorm: number;
  tockYNorm: number;
  jitterNorm: number;
}

export interface CalibreAnatomyLayer {
  layerNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  code: string;
  nameEn: string;
  nameVi: string;
  shortLabelEn: string;
  shortLabelVi: string;
  explodeTarget: number;
  hallmarkFinishEn: string;
  hallmarkFinishVi: string;
  metallurgyEn: string;
  metallurgyVi: string;
  toleranceSpec: string;
}
