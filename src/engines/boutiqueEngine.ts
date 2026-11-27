import {
  COLLECTOR_DEPOSIT_VND,
  ENTERPRISE_LICENSE_VND,
  USD_EXCHANGE_RATE,
  getCalibreById,
  getCaseMetalById,
  getDialFinishById,
  getStrapById,
} from '../data/horologyCatalog';
import type {
  CoscAuditReport,
  Currency,
  PriceBreakdown,
  VaultBuild,
  WatchConfiguration,
} from '../types/horology';

export const VAULT_STORAGE_KEY = 'chronos_horology_collector_vault_v1';
export const ENGRAVING_MAX_LEN = 24;
export const ENGRAVING_FEE_VND = 15_000_000;

/**
 * Sanitizes custom laser engraving text for the 3D sapphire caseback texture:
 * strips HTML/control chars, uppercases, restricts to safe horological character set, max 24 chars.
 */
export function sanitizeEngraving(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 .\-/&']/g, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, ENGRAVING_MAX_LEN);
}

/**
 * Generates a unique allocation serial number in CHR-2026-XXXX format.
 */
export function generateSerialNumber(seed?: number): string {
  const num =
    typeof seed === 'number'
      ? Math.abs(Math.floor(seed)) % 10000
      : Math.floor(100 + Math.random() * 9899);
  return `CHR-2026-${String(num).padStart(4, '0')}`;
}

/**
 * Computes full bespoke timepiece valuation in VND and USD, plus Commercial Flagship License
 * (26.900.000 VND) and Collector Allocation Deposit (50.000.000 VND).
 */
export function computeWatchPricing(config: WatchConfiguration): PriceBreakdown {
  const calibre = getCalibreById(config.calibreId);
  const metal = getCaseMetalById(config.caseMetalId);
  const dial = getDialFinishById(config.dialFinishId);
  const strap = getStrapById(config.strapId);
  const cleanEngraving = sanitizeEngraving(config.engraving).trim();
  const engravingFeeVnd = cleanEngraving.length > 0 ? ENGRAVING_FEE_VND : 0;

  const totalVnd = Math.max(
    100_000_000,
    calibre.basePriceVnd +
      metal.priceDeltaVnd +
      dial.priceDeltaVnd +
      strap.priceDeltaVnd +
      engravingFeeVnd,
  );
  const totalUsd = Math.round(totalVnd / USD_EXCHANGE_RATE);

  return {
    baseVnd: calibre.basePriceVnd,
    caseDeltaVnd: metal.priceDeltaVnd,
    dialDeltaVnd: dial.priceDeltaVnd,
    strapDeltaVnd: strap.priceDeltaVnd,
    engravingFeeVnd,
    totalVnd,
    totalUsd,
    collectorDepositVnd: COLLECTOR_DEPOSIT_VND,
    enterpriseLicenseVnd: ENTERPRISE_LICENSE_VND,
  };
}

/**
 * Formats VND or USD currency cleanly using standard grouping separators.
 */
export function formatCurrency(amountVnd: number, currency: Currency): string {
  if (currency === 'USD') {
    const usd = Math.round(amountVnd / USD_EXCHANGE_RATE);
    return `$${usd.toLocaleString('en-US')}`;
  }
  const rounded = Math.round(amountVnd);
  const formatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${rounded < 0 ? '-' : ''}${formatted} VND`;
}

/**
 * Reads saved Collector Vault timepieces from localStorage safely.
 */
export function loadCollectorVault(): VaultBuild[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is VaultBuild =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as VaultBuild).id === 'string' &&
        Boolean((item as VaultBuild).config),
    );
  } catch {
    return [];
  }
}

/**
 * Persists Collector Vault entries to localStorage safely.
 */
export function persistCollectorVault(builds: VaultBuild[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(builds.slice(0, 20)));
  } catch {
    // Ignore storage quota restrictions gracefully
  }
}

/**
 * Creates a snapshot entry for the Collector Vault.
 */
export function createVaultBuild(
  config: WatchConfiguration,
  cosc: CoscAuditReport,
  nowIso?: string,
): VaultBuild {
  const pricing = computeWatchPricing(config);
  const cleanConfig: WatchConfiguration = {
    ...config,
    engraving: sanitizeEngraving(config.engraving),
  };
  return {
    id: `${cleanConfig.serialNumber}-${Date.now().toString(36)}`,
    savedAtIso: nowIso ?? new Date().toISOString(),
    config: cleanConfig,
    totalPriceVnd: pricing.totalVnd,
    totalPriceUsd: pricing.totalUsd,
    coscMeanRate: cosc.meanDailyRate,
    coscCertified: cosc.coscCertified,
  };
}

/**
 * Escapes RFC-4180 CSV field safely.
 */
function csvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds a UTF-8 BOM JSON specification dossier string.
 */
export function serializeDossierJsonBom(
  config: WatchConfiguration,
  cosc: CoscAuditReport,
): string {
  const calibre = getCalibreById(config.calibreId);
  const metal = getCaseMetalById(config.caseMetalId);
  const dial = getDialFinishById(config.dialFinishId);
  const strap = getStrapById(config.strapId);
  const pricing = computeWatchPricing(config);

  const payload = {
    maison: 'CHRONOS HOROLOGY GENEVE',
    exportedAt: new Date().toISOString(),
    serialNumber: config.serialNumber,
    engraving: sanitizeEngraving(config.engraving),
    calibre: {
      code: calibre.code,
      name: calibre.name,
      frequencyVph: calibre.frequencyVph,
      powerReserveHours: calibre.powerReserveHours,
      jewels: calibre.jewels,
      components: calibre.components,
    },
    bespokeSpecification: {
      caseMetal: metal.nameEn,
      alloy: metal.alloySpec,
      dialFinish: dial.nameEn,
      strap: strap.nameEn,
    },
    valuation: pricing,
    coscAudit: cosc,
  };

  return `\uFEFF${JSON.stringify(payload, null, 2)}`;
}

/**
 * Builds a UTF-8 BOM CSV dossier covering configuration specs and all 6 COSC positions.
 */
export function serializeDossierCsvBom(
  config: WatchConfiguration,
  cosc: CoscAuditReport,
): string {
  const calibre = getCalibreById(config.calibreId);
  const metal = getCaseMetalById(config.caseMetalId);
  const dial = getDialFinishById(config.dialFinishId);
  const strap = getStrapById(config.strapId);
  const pricing = computeWatchPricing(config);

  const rows: Array<Array<string | number | boolean>> = [
    ['Section', 'Attribute', 'Value', 'Unit / Notes'],
    ['Allocation', 'Serial Number', config.serialNumber, 'Unique Atelier Serial'],
    ['Allocation', 'Caseback Engraving', sanitizeEngraving(config.engraving) || 'NONE', 'Laser Etched'],
    ['Calibre', 'Code', calibre.code, calibre.name],
    ['Calibre', 'Frequency', calibre.frequencyVph, 'vph (beats/hour)'],
    ['Calibre', 'Power Reserve', calibre.powerReserveHours, 'hours'],
    ['Calibre', 'Jewels / Components', `${calibre.jewels} / ${calibre.components}`, 'Synthetic Ruby Chatons'],
    ['Bespoke', 'Case Metal', metal.nameEn, metal.alloySpec],
    ['Bespoke', 'Skeleton Dial', dial.nameEn, dial.finishNoteEn],
    ['Bespoke', 'Strap / Bracelet', strap.nameEn, strap.materialNoteEn],
    ['Valuation', 'Bespoke Valuation (VND)', pricing.totalVnd, 'VND'],
    ['Valuation', 'Bespoke Valuation (USD)', pricing.totalUsd, 'USD'],
    ['Valuation', 'Enterprise Commercial License', pricing.enterpriseLicenseVnd, 'VND'],
    ['COSC Audit', 'Status', cosc.coscCertified ? 'PASS' : 'FAIL', `Temp ${cosc.temperatureC}C`],
    ['COSC Audit', 'Mean Daily Rate', cosc.meanDailyRate, 's/day (ISO 3159: -4/+6)'],
    ['COSC Audit', 'Average Amplitude', cosc.averageAmplitudeDeg, 'deg'],
    ['COSC Audit', 'Beat Error', cosc.beatErrorMs, 'ms'],
  ];

  for (const pos of cosc.positions) {
    rows.push([
      'COSC Position',
      pos.labelEn,
      pos.rateSecPerDay,
      `s/day | Amp ${pos.amplitudeDeg} deg | ${pos.withinTolerance ? 'PASS' : 'FAIL'}`,
    ]);
  }

  return `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}`;
}
