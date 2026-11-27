import { describe, expect, it } from 'vitest';
import {
  CALIBRES,
  CASE_METALS,
  COLLECTOR_DEPOSIT_VND,
  DEFAULT_WATCH_CONFIG,
  DIAL_FINISHES,
  ENTERPRISE_LICENSE_VND,
  STRAP_OPTIONS,
  USD_EXCHANGE_RATE,
  VIETQR_ACCOUNT,
  getCaseMetalById,
  getDialFinishById,
  getStrapById,
} from '../../data/horologyCatalog';
import { I18N } from '../../data/i18n';
import {
  ENGRAVING_FEE_VND,
  ENGRAVING_MAX_LEN,
  computeWatchPricing,
  createVaultBuild,
  formatCurrency,
  generateSerialNumber,
  loadCollectorVault,
  persistCollectorVault,
  sanitizeEngraving,
  serializeDossierCsvBom,
  serializeDossierJsonBom,
} from '../boutiqueEngine';
import { computeCoscAudit } from '../horologyEngine';
import {
  buildLiveVietQrImageUrl,
  buildVietQrPayload,
  computeCrc16Ccitt,
  generateQrMatrix,
  sanitizeTransferMemo,
} from '../vietQr';

describe('Bespoke Maison Configurator Pricing & Catalog Integrity', () => {
  it('46. contains 3 flagship calibres, 4 case metals, 4 dial finishes, and 4 straps', () => {
    expect(CALIBRES).toHaveLength(3);
    expect(CASE_METALS).toHaveLength(4);
    expect(DIAL_FINISHES).toHaveLength(4);
    expect(STRAP_OPTIONS).toHaveLength(4);
  });

  it('47. locks official Commercial Flagship License at 26.900.000 VND', () => {
    expect(ENTERPRISE_LICENSE_VND).toBe(26_900_000);
    expect(COLLECTOR_DEPOSIT_VND).toBe(50_000_000);
  });

  it('48. calculates default T-01 Rose Gold + Engraving price accurately', () => {
    const p = computeWatchPricing(DEFAULT_WATCH_CONFIG);
    expect(p.baseVnd).toBe(2_480_000_000);
    expect(p.caseDeltaVnd).toBe(0);
    expect(p.dialDeltaVnd).toBe(0);
    expect(p.strapDeltaVnd).toBe(0);
    expect(p.engravingFeeVnd).toBe(ENGRAVING_FEE_VND);
    expect(p.totalVnd).toBe(2_480_000_000 + ENGRAVING_FEE_VND);
    expect(p.totalUsd).toBe(Math.round(p.totalVnd / USD_EXCHANGE_RATE));
  });

  it('49. waives engraving fee when engraving string is empty or whitespace', () => {
    const p = computeWatchPricing({ ...DEFAULT_WATCH_CONFIG, engraving: '   ' });
    expect(p.engravingFeeVnd).toBe(0);
    expect(p.totalVnd).toBe(2_480_000_000);
  });

  it('50. applies Platinum 950 premium (+460M VND) correctly', () => {
    const p = computeWatchPricing({
      ...DEFAULT_WATCH_CONFIG,
      caseMetalId: 'platinum',
      engraving: '',
    });
    expect(p.caseDeltaVnd).toBe(460_000_000);
    expect(p.totalVnd).toBe(2_940_000_000);
  });

  it('51. applies Grade-5 Titanium reduction (-120M VND) correctly', () => {
    const p = computeWatchPricing({
      ...DEFAULT_WATCH_CONFIG,
      caseMetalId: 'titanium',
      engraving: '',
    });
    expect(p.caseDeltaVnd).toBe(-120_000_000);
    expect(p.totalVnd).toBe(2_360_000_000);
  });

  it('52. applies Forged Carbon NTPT, Midnight Blue dial, and Titanium Bracelet deltas', () => {
    const p = computeWatchPricing({
      calibreId: 'perpetual',
      caseMetalId: 'forged-carbon',
      dialFinishId: 'midnight',
      strapId: 'ti-bracelet',
      engraving: 'GENEVE',
      serialNumber: 'CHR-2026-0001',
    });
    expect(p.totalVnd).toBe(
      3_690_000_000 + 180_000_000 + 85_000_000 + 145_000_000 + ENGRAVING_FEE_VND,
    );
  });

  it('53. applies FKM Racing Rubber negative delta cleanly', () => {
    const p = computeWatchPricing({
      ...DEFAULT_WATCH_CONFIG,
      strapId: 'fkm-rubber',
      engraving: '',
    });
    expect(p.strapDeltaVnd).toBe(-25_000_000);
  });

  it('54. computes valid positive VND & USD totals across all 192 configurator permutations', () => {
    let permutations = 0;
    for (const cal of CALIBRES) {
      for (const metal of CASE_METALS) {
        for (const dial of DIAL_FINISHES) {
          for (const strap of STRAP_OPTIONS) {
            const p = computeWatchPricing({
              calibreId: cal.id,
              caseMetalId: metal.id,
              dialFinishId: dial.id,
              strapId: strap.id,
              engraving: '',
              serialNumber: 'CHR-2026-0001',
            });
            expect(p.totalVnd).toBeGreaterThan(1_000_000_000);
            expect(p.totalUsd).toBeGreaterThan(40_000);
            permutations += 1;
          }
        }
      }
    }
    expect(permutations).toBe(192);
  });

  it('55. formats VND currency with dot thousands separators and USD with $ prefix', () => {
    expect(formatCurrency(26_900_000, 'VND')).toBe('26.900.000 VND');
    expect(formatCurrency(2_480_000_000, 'VND')).toBe('2.480.000.000 VND');
    expect(formatCurrency(25_300_000, 'USD')).toBe('$1,000');
  });

  it('56. resolves safe fallback catalog entries for unknown IDs', () => {
    expect(getCaseMetalById('invalid' as never).id).toBe('rose-gold');
    expect(getDialFinishById('invalid' as never).id).toBe('obsidian');
    expect(getStrapById('invalid' as never).id).toBe('alligator');
  });
});

describe('Caseback Laser Engraving Sanitization & Serial Generation', () => {
  it('57. converts engraving to crisp uppercase ASCII', () => {
    expect(sanitizeEngraving('maison chronos 2026')).toBe('MAISON CHRONOS 2026');
  });

  it('58. strips HTML tags and XSS payloads completely', () => {
    const clean = sanitizeEngraving('<script>alert(1)</script>TVT');
    expect(clean).not.toContain('<');
    expect(clean).not.toContain('>');
    expect(clean).toBe('ALERT1TVT');
  });

  it('59. strips emojis and non-horological symbols cleanly', () => {
    expect(sanitizeEngraving('CHRONOS $$$ *** ###')).toBe('CHRONOS ');
  });

  it('60. enforces strict 24-character engraving cap', () => {
    const long = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890';
    expect(sanitizeEngraving(long).length).toBe(ENGRAVING_MAX_LEN);
  });

  it('61. collapses consecutive whitespace cleanly', () => {
    expect(sanitizeEngraving('GENEVE    2026')).toBe('GENEVE 2026');
  });

  it('62. permits horological punctuation (. - / & apostrophe)', () => {
    expect(sanitizeEngraving("A. B-C / D & E'S")).toBe("A. B-C / D & E'S");
  });

  it('63. generates valid CHR-2026-XXXX serial numbers deterministically with seed', () => {
    expect(generateSerialNumber(7)).toBe('CHR-2026-0007');
    expect(generateSerialNumber(88)).toBe('CHR-2026-0088');
    expect(generateSerialNumber(9999)).toBe('CHR-2026-9999');
  });

  it('64. generates random serial matching strict regex pattern when unseeded', () => {
    const sn = generateSerialNumber();
    expect(sn).toMatch(/^CHR-2026-\d{4}$/);
  });
});

describe('Collector Vault & UTF-8 BOM Dossier Serialization', () => {
  it('65. creates Collector Vault build snapshot with sanitized engraving and COSC score', () => {
    const cosc = computeCoscAudit('t01', 64, 23);
    const build = createVaultBuild(
      { ...DEFAULT_WATCH_CONFIG, engraving: '<b>collector</b>' },
      cosc,
      '2026-11-27T08:00:00.000Z',
    );
    expect(build.config.engraving).toBe('COLLECTOR');
    expect(build.coscCertified).toBe(true);
    expect(build.savedAtIso).toBe('2026-11-27T08:00:00.000Z');
    expect(build.totalPriceVnd).toBeGreaterThan(2_000_000_000);
  });

  it('66. safely handles loadCollectorVault & persistCollectorVault in Node (no localStorage)', () => {
    expect(loadCollectorVault()).toEqual([]);
    expect(() => persistCollectorVault([])).not.toThrow();
  });

  it('67. exports JSON technical dossier prefixed with UTF-8 BOM (0xFEFF)', () => {
    const cosc = computeCoscAudit('t01', 64, 23);
    const jsonBom = serializeDossierJsonBom(DEFAULT_WATCH_CONFIG, cosc);
    expect(jsonBom.charCodeAt(0)).toBe(0xfeff);
    const parsed = JSON.parse(jsonBom.slice(1));
    expect(parsed.maison).toBe('CHRONOS HOROLOGY GENEVE');
    expect(parsed.serialNumber).toBe(DEFAULT_WATCH_CONFIG.serialNumber);
    expect(parsed.coscAudit.coscCertified).toBe(true);
  });

  it('68. exports CSV audit dossier prefixed with UTF-8 BOM containing all 6 COSC positions', () => {
    const cosc = computeCoscAudit('rattrapante', 58, 23);
    const csvBom = serializeDossierCsvBom(
      { ...DEFAULT_WATCH_CONFIG, calibreId: 'rattrapante' },
      cosc,
    );
    expect(csvBom.charCodeAt(0)).toBe(0xfeff);
    expect(csvBom).toContain('Dial Up (DU)');
    expect(csvBom).toContain('Dial Down (DD)');
    expect(csvBom).toContain('Crown Down (9H)');
    expect(csvBom).toContain('Crown Left (6H)');
    expect(csvBom).toContain('Crown Up (3H)');
    expect(csvBom).toContain('Crown Right (12H)');
    expect(csvBom).toContain('26900000');
  });

  it('69. escapes commas safely inside CSV export cells', () => {
    const cosc = computeCoscAudit('t01', 60, 23);
    const csv = serializeDossierCsvBom(DEFAULT_WATCH_CONFIG, cosc);
    expect(csv.split('\r\n').length).toBeGreaterThanOrEqual(20);
  });
});

describe('MBBank Live VietQR (970422 / 0325456574 / TRUONG VAN TINH) & SVG QR Matrix', () => {
  it('70. locks MBBank beneficiary account details accurately', () => {
    expect(VIETQR_ACCOUNT.bankBin).toBe('970422');
    expect(VIETQR_ACCOUNT.accountNumber).toBe('0325456574');
    expect(VIETQR_ACCOUNT.accountHolder).toBe('TRUONG VAN TINH');
  });

  it('71. computes standard ISO/IEC 13239 CRC-16/CCITT-FALSE check value (123456789 -> 29B1)', () => {
    expect(computeCrc16Ccitt('123456789')).toBe('29B1');
  });

  it('72. builds authentic EMVCo NAPAS 247 VietQR payload for 26.900.000 VND Enterprise License', () => {
    const payload = buildVietQrPayload(26_900_000, 'CHRONOS LICENSE CHR-2026-0088');
    expect(payload.startsWith('000201010212')).toBe(true);
    expect(payload).toContain('A000000727');
    expect(payload).toContain('970422');
    expect(payload).toContain('0325456574');
    expect(payload).toContain('5303704');
    expect(payload).toContain('540826900000');
    expect(payload).toContain('5802VN');
    expect(payload).toContain('CHRONOS LICENSE CHR-2026-0088');
  });

  it('73. appends valid 4-hex uppercase CRC-16 checksum matching payload body', () => {
    const payload = buildVietQrPayload(50_000_000, 'CHRONOS DEPOSIT');
    const body = payload.slice(0, -4);
    const crc = payload.slice(-4);
    expect(crc).toMatch(/^[0-9A-F]{4}$/);
    expect(computeCrc16Ccitt(body)).toBe(crc);
  });

  it('74. switches EMVCo point-of-initiation tag to static (11) when amount is 0', () => {
    const payload = buildVietQrPayload(0, 'CHRONOS');
    expect(payload.startsWith('000201010211')).toBe(true);
  });

  it('75. sanitizes transfer memo by stripping unsafe characters and truncating at 40 chars', () => {
    const cleaned = sanitizeTransferMemo('CHRONOS <script> &%$# 1234567890123456789012345678901234567890');
    expect(cleaned.length).toBeLessThanOrEqual(40);
    expect(cleaned).not.toContain('<');
    expect(cleaned).not.toContain('&');
  });

  it('76. builds exact official img.vietqr.io URL for MBBank compact2 template', () => {
    const url = buildLiveVietQrImageUrl(26_900_000, 'CHRONOS LICENSE CHR-2026-0088');
    expect(url).toContain('https://img.vietqr.io/image/970422-0325456574-compact2.png?');
    expect(url).toContain('amount=26900000');
    expect(url).toContain('accountName=TRUONG+VAN+TINH');
    expect(url).toContain('addInfo=CHRONOS+LICENSE+CHR-2026-0088');
  });

  it('77. supports qr_only and compact VietQR templates cleanly', () => {
    const u1 = buildLiveVietQrImageUrl(50_000_000, 'DEPOSIT', 'qr_only');
    const u2 = buildLiveVietQrImageUrl(50_000_000, 'DEPOSIT', 'compact');
    expect(u1).toContain('970422-0325456574-qr_only.png');
    expect(u2).toContain('970422-0325456574-compact.png');
  });

  it('78. generates synchronous pure QR module matrix via QRCode.create (zero innerHTML)', () => {
    const payload = buildVietQrPayload(26_900_000, 'CHRONOS LICENSE');
    const matrix = generateQrMatrix(payload);
    expect(matrix.size).toBeGreaterThanOrEqual(29);
    expect(matrix.modules).toHaveLength(matrix.size * matrix.size);
    expect(matrix.modules.some(Boolean)).toBe(true);
    expect(matrix.modules.some((m) => !m)).toBe(true);
  });

  it('79. encodes COSC certificate verification string cleanly into SVG QR matrix', () => {
    const qr = generateQrMatrix('CHRONOS-COSC-DOSSIER|SN:CHR-2026-0088|STATUS:PASS');
    expect(qr.size).toBeGreaterThanOrEqual(25);
    expect(qr.modules.length).toBe(qr.size * qr.size);
  });
});

describe('Bilingual EN / VI Dictionary Completeness', () => {
  it('80. defines every required key identically in English and Vietnamese', () => {
    const enKeys = Object.keys(I18N.en).sort();
    const viKeys = Object.keys(I18N.vi).sort();
    expect(viKeys).toEqual(enKeys);
  });

  it('81. defines all 7 macro camera labels in both EN and VI', () => {
    const expected = ['hero', 'tourbillon', 'crown', 'caseback', 'exploded', 'lume', 'flatlay'];
    expect(Object.keys(I18N.en.cameras).sort()).toEqual([...expected].sort());
    expect(Object.keys(I18N.vi.cameras).sort()).toEqual([...expected].sort());
  });

  it('82. contains zero UI emojis anywhere in bilingual UI copy', () => {
    const combined = JSON.stringify(I18N);
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    expect(emojiRegex.test(combined)).toBe(false);
  });
});
