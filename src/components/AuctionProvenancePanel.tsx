import { useEffect, useMemo, useState } from 'react';
import {
  AUCTION_HORIZON_MAX_YEARS,
  AUCTION_HORIZON_MIN_YEARS,
  AUCTION_HOUSE_PROFILES,
  AUCTION_METAL_PROFILES,
  computeAuctionProvenanceModel,
  resolveAuctionMetalId,
} from '../engines/auctionProvenanceEngine';
import type {
  AuctionHouseId,
  AuctionMetalId,
  CalibreId,
  CaseMetalId,
  Language,
  ProductionEditionSize,
} from '../types/horology';
import { ShieldCheckIcon, TrendChartIcon } from './Icons';

interface AuctionProvenancePanelProps {
  calibreId: CalibreId;
  activeCaseMetalId: CaseMetalId;
  serialNumber: string;
  language: Language;
}

const AUCTION_METALS: AuctionMetalId[] = ['titanium', 'rose-gold', 'platinum'];
const EDITION_SIZES: ProductionEditionSize[] = [12, 25, 50];
const AUCTION_HOUSES: AuctionHouseId[] = [
  'phillips-geneva',
  'christies-geneva',
  'sothebys-fine-watches',
];

const COPY = {
  en: {
    badge: 'SECONDARY AUCTION LEDGER & PROVENANCE VALUATION',
    title: '15-Year Collector Provenance & Auction Appreciation Modeler',
    subtitle:
      'Project secondary hammer valuations across Phillips Geneva, Christie\'s, and Sotheby\'s over 1–15 years based on precious case metal, edition scarcity, original Box & Papers completeness, and continuous HMAC-SHA256 Digital Passport service provenance (+18% collector premium).',
    metalLabel: 'Case Metal Rarity Tier',
    editionLabel: 'Production Scarcity (Numbered Edition)',
    houseLabel: 'Geneva Auction House Venue',
    provenanceLabel: 'Provenance & Cryptographic Continuity',
    boxPapersTitle: 'Original Box & Geneva Papers',
    boxPapersDesc: '+12% complete full-set hammer liquidity vs -10% naked discount',
    hmacTitle: 'HMAC-SHA256 Service History Continuity',
    hmacDesc: '+18% verified Maison cryptographic passport & atelier archive premium',
    horizonLabel: 'Collector Holding Horizon',
    chartTitle: '15-Year Secondary Auction Valuation Fan (P10 / P50 / P90)',
    legendP90: 'P90 Trophy Auction',
    legendP50: 'P50 Median Hammer',
    legendP10: 'P10 Conservative',
    legendRetail: 'Day-1 Boutique Retail Basis',
    kpiRetail: 'Boutique Acquisition Basis',
    kpiP10: 'P10 Conservative',
    kpiP50: 'P50 Median Hammer',
    kpiP90: 'P90 Trophy Result',
    ledgerTitle: 'Milestone Auction Valuation Schedule',
    colYear: 'Horizon',
    colP10: 'P10 Conservative',
    colP50: 'P50 Median Hammer',
    colP90: 'P90 Trophy Auction',
    colMultiple: 'Median Multiple',
    verifiedActive: 'ACTIVE (+18%)',
    verifiedOff: 'UNVERIFIED (0%)',
    included: 'FULL SET (+12%)',
    missing: 'MISSING (-10%)',
  },
  vi: {
    badge: 'SỔ CÁI ĐẤU GIÁ THỨ CẤP & ĐỊNH GIÁ XUẤT XỨ',
    title: 'Mô Hình Định Giá Sưu Tập & Tăng Trưởng Đấu Giá 15 Năm',
    subtitle:
      'Dự phóng giá gõ búa đấu giá thứ cấp tại Phillips Geneva, Christie\'s và Sotheby\'s trong 1–15 năm theo vật liệu vỏ, độ hiếm giới hạn, đầy đủ Hộp & Giấy tờ và chuỗi bảo dưỡng hộ chiếu số HMAC-SHA256 (+18% giá trị gia tăng xuất xứ).',
    metalLabel: 'Phân Hạng Vật Liệu Vỏ',
    editionLabel: 'Độ Hiếm Giới Hạn (Phiên Bản Đánh Số)',
    houseLabel: 'Sàn Đấu Giá Geneva',
    provenanceLabel: 'Hồ Sơ Xuất Xứ & Hộ Chiếu Mật Mã',
    boxPapersTitle: 'Hộp Gốc & Giấy Chứng Nhận Geneva',
    boxPapersDesc: '+12% thanh khoản nguyên bộ so với -10% khi thiếu giấy tờ',
    hmacTitle: 'Chuỗi Lịch Sử Bảo Dưỡng HMAC-SHA256',
    hmacDesc: '+18% giá trị xuất xứ từ hộ chiếu số ký mật mã của xưởng Geneva',
    horizonLabel: 'Kỳ Hạn Nắm Giữ Sưu Tập',
    chartTitle: 'Đồ Thị Tăng Trưởng Đấu Giá 15 Năm (P10 / P50 / P90)',
    legendP90: 'P90 Đấu Giá Kỷ Lục',
    legendP50: 'P50 Trung Vị Thị Trường',
    legendP10: 'P10 Thận Trọng',
    legendRetail: 'Giá Xuất Xưởng Ban Đầu',
    kpiRetail: 'Giá Mua Xuất Xưởng',
    kpiP10: 'P10 Thận Trọng',
    kpiP50: 'P50 Trung Vị',
    kpiP90: 'P90 Đấu Giá Kỷ Lục',
    ledgerTitle: 'Bảng Dự Phóng Đấu Giá Theo Mốc Năm',
    colYear: 'Mốc Năm',
    colP10: 'P10 Thận Trọng',
    colP50: 'P50 Trung Vị',
    colP90: 'P90 Đấu Giá Kỷ Lục',
    colMultiple: 'Bội Số Trung Vị',
    verifiedActive: 'ĐÃ XÁC THỰC (+18%)',
    verifiedOff: 'CHƯA XÁC THỰC (0%)',
    included: 'ĐẦY ĐỦ (+12%)',
    missing: 'THIẾU BỘ (-10%)',
  },
} as const;

function formatUsdCompact(usd: number): string {
  if (usd >= 1_000_000) {
    return `$${(usd / 1_000_000).toFixed(2)}M`;
  }
  return `$${Math.round(usd / 1000)}k`;
}

function formatUsdExact(usd: number): string {
  return `$${Math.round(usd).toLocaleString('en-US')}`;
}

export function AuctionProvenancePanel({
  calibreId,
  activeCaseMetalId,
  serialNumber,
  language,
}: AuctionProvenancePanelProps) {
  const [caseMetal, setCaseMetal] = useState<AuctionMetalId>(() =>
    resolveAuctionMetalId(activeCaseMetalId),
  );
  const [editionSize, setEditionSize] = useState<ProductionEditionSize>(25);
  const [auctionHouse, setAuctionHouse] =
    useState<AuctionHouseId>('phillips-geneva');
  const [hasBoxAndPapers, setHasBoxAndPapers] = useState<boolean>(true);
  const [hasHmacServiceHistory, setHasHmacServiceHistory] =
    useState<boolean>(true);
  const [horizonYears, setHorizonYears] = useState<number>(15);

  useEffect(() => {
    setCaseMetal(resolveAuctionMetalId(activeCaseMetalId));
  }, [activeCaseMetalId]);

  const t = COPY[language];

  const report = useMemo(
    () =>
      computeAuctionProvenanceModel({
        calibreId,
        caseMetal,
        editionSize,
        auctionHouse,
        hasBoxAndPapers,
        hasHmacServiceHistory,
        horizonYears,
      }),
    [
      calibreId,
      caseMetal,
      editionSize,
      auctionHouse,
      hasBoxAndPapers,
      hasHmacServiceHistory,
      horizonYears,
    ],
  );

  // SVG 15-Year Collector Valuation Fan Chart Geometry
  const chartW = 720;
  const chartH = 310;
  const padL = 64;
  const padR = 24;
  const padT = 22;
  const padB = 38;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const maxVal = Math.max(
    report.series[AUCTION_HORIZON_MAX_YEARS].p90TrophyUsd * 1.08,
    report.retailPriceUsd * 1.5,
  );
  const minVal = Math.max(
    0,
    Math.min(
      report.retailPriceUsd * 0.72,
      report.series[0].p10ConservativeUsd * 0.82,
    ),
  );

  const toX = (year: number) =>
    padL + (year / AUCTION_HORIZON_MAX_YEARS) * plotW;
  const toY = (usd: number) =>
    padT + plotH - ((usd - minVal) / Math.max(1, maxVal - minVal)) * plotH;

  const p90Path = report.series
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.year).toFixed(1)},${toY(p.p90TrophyUsd).toFixed(1)}`)
    .join(' ');
  const p50Path = report.series
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.year).toFixed(1)},${toY(p.p50MedianUsd).toFixed(1)}`)
    .join(' ');
  const p10Path = report.series
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.year).toFixed(1)},${toY(p.p10ConservativeUsd).toFixed(1)}`)
    .join(' ');

  // Shaded P10-P90 Confidence Envelope Polygon
  const fanAreaPath = `${p90Path} ${[...report.series]
    .reverse()
    .map((p) => `L${toX(p.year).toFixed(1)},${toY(p.p10ConservativeUsd).toFixed(1)}`)
    .join(' ')} Z`;

  const retailY = toY(report.retailPriceUsd);
  const horizonX = toX(report.horizonYears);
  const horizonP50Y = toY(report.horizonValuation.p50MedianUsd);
  const horizonP90Y = toY(report.horizonValuation.p90TrophyUsd);
  const horizonP10Y = toY(report.horizonValuation.p10ConservativeUsd);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) =>
    Math.round(minVal + (maxVal - minVal) * frac),
  );
  const milestones = [1, 3, 5, 10, 15].map((yr) => report.series[yr]);

  return (
    <section
      id="auction-provenance"
      data-testid="auction-provenance-panel"
      className="scroll-mt-28 border-t border-[var(--border)] bg-[var(--bg-subtle)] py-16 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Centered Geneva Auction Monograph Header */}
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <span className="h-px w-8 bg-[var(--gold)] sm:w-12" aria-hidden="true" />
            <p className="font-mono-tech text-[10px] font-semibold tracking-[0.26em] text-[var(--gold-text)] uppercase">
              {t.badge}
            </p>
            <span className="h-px w-8 bg-[var(--gold)] sm:w-12" aria-hidden="true" />
          </div>

          <h2 className="mt-3 font-serif-luxury text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-5xl">
            {t.title}
          </h2>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
            {t.subtitle}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <span
              data-testid="auction-liquidity-grade"
              className="inline-flex items-center gap-2 rounded-[2px] border border-[var(--pass-border)] bg-[var(--pass-bg)] px-4 py-2 font-mono-tech text-[11px] font-semibold tracking-[0.18em] text-[var(--pass-ink)] uppercase"
            >
              <TrendChartIcon className="h-4 w-4 shrink-0" />
              <span>{report.liquidityGrade}</span>
            </span>
            <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono-tech text-[10.5px] font-semibold tracking-[0.14em] text-[var(--gold-text)] uppercase">
              {serialNumber} &bull; CAGR +{report.annualMedianCagrPct.toFixed(2)}%/yr
            </span>
          </div>
        </div>

        {/* 12-Column Valuation Studio Grid */}
        <div className="mt-10 grid gap-6 lg:grid-cols-12">
          {/* Left 5 Columns: Provenance Ledger Parameters */}
          <div className="maison-folio space-y-4 rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-5 sm:p-6 lg:col-span-5">
            {/* 1. Case Metal Rarity Tier */}
            <div>
              <p className="font-mono-tech text-[10px] font-semibold tracking-[0.18em] uppercase text-[var(--muted)]">
                {t.metalLabel}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {AUCTION_METALS.map((m) => {
                  const active = caseMetal === m;
                  const meta = AUCTION_METAL_PROFILES[m];
                  return (
                    <button
                      key={m}
                      type="button"
                      data-testid={`auction-metal-${m}`}
                      onClick={() => setCaseMetal(m)}
                      className={`rounded-[2px] border px-2 py-2 text-left font-mono-tech text-[10px] font-semibold transition ${
                        active
                          ? 'border-[#b58931] bg-[#0d2b20] text-[#f7f3eb]'
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)]'
                      }`}
                    >
                      <span className="block break-words leading-snug">
                        {language === 'vi' ? meta.labelVi : meta.labelEn}
                      </span>
                      <span
                        className={`mt-0.5 block text-[9px] ${
                          active ? 'text-[#d8b263]' : 'text-[var(--muted)]'
                        }`}
                      >
                        +{(meta.baseCagr * 100).toFixed(1)}% base
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Production Scarcity (Edition of 12 / 25 / 50) */}
            <div className="border-t border-[var(--border)] pt-3.5">
              <p className="font-mono-tech text-[10px] font-semibold tracking-[0.18em] uppercase text-[var(--muted)]">
                {t.editionLabel}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {EDITION_SIZES.map((ed) => {
                  const active = editionSize === ed;
                  return (
                    <button
                      key={ed}
                      type="button"
                      data-testid={`auction-edition-${ed}`}
                      onClick={() => setEditionSize(ed)}
                      className={`rounded-[2px] border px-2.5 py-2 font-mono-tech text-[10.5px] font-semibold transition ${
                        active
                          ? 'border-[#b58931] bg-[#0d2b20] text-[#ebd39c]'
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)]'
                      }`}
                    >
                      Edition of {ed}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Auction House Selector */}
            <div className="border-t border-[var(--border)] pt-3.5">
              <p className="font-mono-tech text-[10px] font-semibold tracking-[0.18em] uppercase text-[var(--muted)]">
                {t.houseLabel}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {AUCTION_HOUSES.map((houseId) => {
                  const active = auctionHouse === houseId;
                  const meta = AUCTION_HOUSE_PROFILES[houseId];
                  return (
                    <button
                      key={houseId}
                      type="button"
                      data-testid={`auction-house-${houseId}`}
                      onClick={() => setAuctionHouse(houseId)}
                      className={`rounded-[2px] border px-2 py-2 font-mono-tech text-[10px] font-semibold transition ${
                        active
                          ? 'border-[#b58931] bg-[#0d2b20] text-[#f7f3eb]'
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)]'
                      }`}
                    >
                      {meta.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Provenance Continuity Toggles (Box & Papers + HMAC Service History +18%) */}
            <div className="space-y-2 border-t border-[var(--border)] pt-3.5">
              <p className="font-mono-tech text-[10px] font-semibold tracking-[0.18em] uppercase text-[var(--muted)]">
                {t.provenanceLabel}
              </p>

              <button
                type="button"
                data-testid="auction-box-toggle"
                onClick={() => setHasBoxAndPapers((v) => !v)}
                className={`flex w-full items-start justify-between gap-3 rounded-[2px] border p-3 text-left transition ${
                  hasBoxAndPapers
                    ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                    : 'border-[var(--border)] bg-[var(--bg)]'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-mono-tech text-[11px] font-bold text-[var(--ink)]">
                    {t.boxPapersTitle}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[var(--muted)]">
                    {t.boxPapersDesc}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-[2px] border px-2 py-0.5 font-mono-tech text-[9.5px] font-bold ${
                    hasBoxAndPapers
                      ? 'border-[var(--pass-border)] bg-[var(--pass-bg)] text-[var(--pass-ink)]'
                      : 'border-[var(--ruby)]/60 bg-[var(--ruby-soft)] text-[var(--ruby)]'
                  }`}
                >
                  {hasBoxAndPapers ? t.included : t.missing}
                </span>
              </button>

              <button
                type="button"
                data-testid="auction-hmac-toggle"
                onClick={() => setHasHmacServiceHistory((v) => !v)}
                className={`flex w-full items-start justify-between gap-3 rounded-[2px] border p-3 text-left transition ${
                  hasHmacServiceHistory
                    ? 'border-[#b58931] bg-[#0d2b20] text-[#f7f3eb]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheckIcon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        hasHmacServiceHistory ? 'text-[#d8b263]' : 'text-[var(--muted)]'
                      }`}
                    />
                    <p className="font-mono-tech text-[11px] font-bold">
                      {t.hmacTitle}
                    </p>
                  </div>
                  <p
                    className={`mt-0.5 text-[11px] leading-snug ${
                      hasHmacServiceHistory ? 'text-[#cfc6b4]' : 'text-[var(--muted)]'
                    }`}
                  >
                    {t.hmacDesc}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-[2px] border px-2 py-0.5 font-mono-tech text-[9.5px] font-bold ${
                    hasHmacServiceHistory
                      ? 'border-[#d8b263] bg-[#143d2e] text-[#ebd39c]'
                      : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--muted)]'
                  }`}
                >
                  {hasHmacServiceHistory ? t.verifiedActive : t.verifiedOff}
                </span>
              </button>
            </div>

            {/* 5. Holding Horizon Slider (1..15 Years) */}
            <div className="border-t border-[var(--border)] pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="auction-horizon-slider"
                  className="font-mono-tech text-[10px] font-semibold tracking-[0.16em] uppercase text-[var(--muted)]"
                >
                  {t.horizonLabel}
                </label>
                <span className="font-mono-tech text-xs font-bold text-[var(--gold-text)]">
                  Year {horizonYears} / 15
                </span>
              </div>
              <input
                id="auction-horizon-slider"
                data-testid="auction-horizon-slider"
                type="range"
                min={AUCTION_HORIZON_MIN_YEARS}
                max={AUCTION_HORIZON_MAX_YEARS}
                step={1}
                value={horizonYears}
                onChange={(e) => setHorizonYears(Number(e.target.value))}
                className="horology-slider mt-2"
              />
              <div className="mt-1 flex justify-between font-mono-tech text-[9.5px] text-[var(--muted)]">
                <span>1 yr</span>
                <span>5 yr</span>
                <span>10 yr</span>
                <span>15 yr</span>
              </div>
            </div>
          </div>

          {/* Right 7 Columns: 4 Collector Valuation Plaques + Interactive SVG 15-Year Curve */}
          <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="maison-folio rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-4">
                <p className="font-mono-tech text-[9.5px] tracking-[0.12em] uppercase text-[var(--muted)]">
                  {t.kpiRetail}
                </p>
                <p className="mt-2 font-mono-tech text-lg font-bold text-[var(--ink)]">
                  {formatUsdExact(report.retailPriceUsd)}
                </p>
                <p className="mt-1 font-mono-tech text-[9.5px] text-[var(--muted)]">
                  {report.calibreCode}
                </p>
              </div>

              <div className="maison-folio rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-4">
                <p className="font-mono-tech text-[9.5px] tracking-[0.12em] uppercase text-[var(--muted)]">
                  {t.kpiP10} (Y{report.horizonYears})
                </p>
                <p
                  data-testid="auction-p10-value"
                  className="mt-2 font-mono-tech text-lg font-bold text-[var(--ink-secondary)]"
                >
                  {formatUsdExact(report.horizonValuation.p10ConservativeUsd)}
                </p>
                <p className="mt-1 font-mono-tech text-[9.5px] text-[var(--muted)]">
                  Conservative Floor
                </p>
              </div>

              <div className="maison-folio rounded-[2px] border border-[#b58931] bg-[#0d2b20] p-4 text-[#f7f3eb]">
                <p className="font-mono-tech text-[9.5px] tracking-[0.12em] uppercase text-[#d8b263]">
                  {t.kpiP50} (Y{report.horizonYears})
                </p>
                <p
                  data-testid="auction-p50-value"
                  className="mt-2 font-mono-tech text-lg font-bold text-[#fffdf9]"
                >
                  {formatUsdExact(report.horizonValuation.p50MedianUsd)}
                </p>
                <p className="mt-1 font-mono-tech text-[9.5px] text-[#6ee7b7]">
                  {report.totalMedianGainPct >= 0 ? '+' : ''}
                  {report.totalMedianGainPct.toFixed(1)}% vs Retail
                </p>
              </div>

              <div className="maison-folio rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-4">
                <p className="font-mono-tech text-[9.5px] tracking-[0.12em] uppercase text-[var(--muted)]">
                  {t.kpiP90} (Y{report.horizonYears})
                </p>
                <p
                  data-testid="auction-p90-value"
                  className="mt-2 font-mono-tech text-lg font-bold text-[var(--gold-text)]"
                >
                  {formatUsdExact(report.horizonValuation.p90TrophyUsd)}
                </p>
                <p className="mt-1 font-mono-tech text-[9.5px] text-[var(--muted)]">
                  {AUCTION_HOUSE_PROFILES[report.auctionHouse].shortLabel}
                </p>
              </div>
            </div>

            {/* Interactive SVG 15-Year Collector Valuation Fan Chart */}
            <div className="maison-folio rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <h3 className="font-serif-luxury text-2xl font-semibold text-[var(--ink)]">
                  {t.chartTitle}
                </h3>
                <div className="flex flex-wrap items-center gap-3 font-mono-tech text-[10px]">
                  <span className="inline-flex items-center gap-1.5 text-[var(--gold-text)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--gold)]" />
                    {t.legendP90}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--pass-inline)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--pass-inline)]" />
                    {t.legendP50}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--muted)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--muted)]" />
                    {t.legendP10}
                  </span>
                </div>
              </div>

              <div className="mt-4 w-full overflow-hidden">
                <svg
                  data-testid="auction-svg-chart"
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="h-auto w-full"
                  role="img"
                  aria-label={t.chartTitle}
                >
                  <defs>
                    <linearGradient id="auctionFanGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#b58931" stopOpacity="0.24" />
                      <stop offset="55%" stopColor="#0f5c3f" stopOpacity="0.14" />
                      <stop offset="100%" stopColor="#0f5c3f" stopOpacity="0.03" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal USD Gridlines */}
                  {yTicks.map((val) => {
                    const y = toY(val);
                    return (
                      <g key={val}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={padL + plotW}
                          y2={y}
                          stroke="var(--border-strong)"
                          strokeOpacity="0.38"
                          strokeDasharray="3 4"
                        />
                        <text
                          x={padL - 8}
                          y={y + 3}
                          textAnchor="end"
                          fill="var(--muted)"
                          fontSize="9.5"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {formatUsdCompact(val)}
                        </text>
                      </g>
                    );
                  })}

                  {/* X-Axis Year Labels */}
                  {[0, 3, 6, 9, 12, 15].map((yr) => (
                    <text
                      key={yr}
                      x={toX(yr)}
                      y={chartH - 12}
                      textAnchor="middle"
                      fill="var(--muted)"
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      Y{yr}
                    </text>
                  ))}

                  {/* Retail Purchase Price Horizontal Reference */}
                  <line
                    x1={padL}
                    y1={retailY}
                    x2={padL + plotW}
                    y2={retailY}
                    stroke="var(--ruby)"
                    strokeOpacity="0.55"
                    strokeDasharray="4 4"
                    strokeWidth="1.2"
                  />
                  <text
                    x={padL + 6}
                    y={retailY - 5}
                    fill="var(--ruby)"
                    fontSize="9"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {t.legendRetail}: {formatUsdExact(report.retailPriceUsd)}
                  </text>

                  {/* P10..P90 Collector Valuation Fan Area */}
                  <path d={fanAreaPath} fill="url(#auctionFanGrad)" />

                  {/* P90 Trophy Auction Curve (18K Gold) */}
                  <path
                    data-testid="auction-p90-path"
                    d={p90Path}
                    fill="none"
                    stroke="var(--gold)"
                    strokeWidth="2.3"
                    strokeLinejoin="round"
                  />

                  {/* P50 Median Hammer Curve (Racing Emerald Bold) */}
                  <path
                    data-testid="auction-p50-path"
                    d={p50Path}
                    fill="none"
                    stroke="var(--pass-inline)"
                    strokeWidth="2.8"
                    strokeLinejoin="round"
                  />

                  {/* P10 Conservative Curve (Slate Dashed) */}
                  <path
                    data-testid="auction-p10-path"
                    d={p10Path}
                    fill="none"
                    stroke="var(--muted)"
                    strokeWidth="1.8"
                    strokeDasharray="5 4"
                    strokeLinejoin="round"
                  />

                  {/* Active Holding Horizon Marker */}
                  <line
                    x1={horizonX}
                    y1={padT}
                    x2={horizonX}
                    y2={padT + plotH}
                    stroke="var(--gold)"
                    strokeOpacity="0.7"
                    strokeDasharray="3 3"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx={horizonX}
                    cy={horizonP90Y}
                    r="4"
                    fill="#b58931"
                    stroke="var(--surface)"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={horizonX}
                    cy={horizonP50Y}
                    r="4.8"
                    fill="#0f5c3f"
                    stroke="var(--surface)"
                    strokeWidth="1.8"
                  />
                  <circle
                    cx={horizonX}
                    cy={horizonP10Y}
                    r="3.8"
                    fill="#6f6559"
                    stroke="var(--surface)"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Collector Investment Milestone Ledger */}
        <div className="maison-folio mt-6 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
            <h3 className="font-serif-luxury text-2xl font-semibold text-[var(--ink)]">
              {t.ledgerTitle}
            </h3>
            <span className="font-mono-tech text-[10.5px] font-semibold text-[var(--gold-text)]">
              {report.auctionHouseLabel} &bull; Edition of {report.editionSize} &bull; Provenance {report.provenanceMultiplier.toFixed(2)}x
            </span>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[500px] border-collapse text-left font-mono-tech text-xs">
              <thead>
                <tr className="border-b border-[var(--gold)]/50 text-[var(--muted)] uppercase">
                  <th className="py-2.5 pr-4 font-semibold">{t.colYear}</th>
                  <th className="py-2.5 pr-4 font-semibold">{t.colP10}</th>
                  <th className="py-2.5 pr-4 font-semibold text-[var(--pass-inline)]">{t.colP50}</th>
                  <th className="py-2.5 pr-4 font-semibold text-[var(--gold-text)]">{t.colP90}</th>
                  <th className="py-2.5 text-right font-semibold">{t.colMultiple}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/65">
                {milestones.map((m) => {
                  const mult = m.p50MedianUsd / report.retailPriceUsd;
                  const isSelectedHorizon = m.year === report.horizonYears;
                  return (
                    <tr
                      key={m.year}
                      className={isSelectedHorizon ? 'bg-[var(--gold-soft)]' : undefined}
                    >
                      <td className="py-2.5 pr-4 font-bold text-[var(--ink)]">
                        Year {m.year}
                      </td>
                      <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">
                        {formatUsdExact(m.p10ConservativeUsd)}
                      </td>
                      <td className="py-2.5 pr-4 font-bold text-[var(--pass-inline)]">
                        {formatUsdExact(m.p50MedianUsd)}
                      </td>
                      <td className="py-2.5 pr-4 font-semibold text-[var(--gold-text)]">
                        {formatUsdExact(m.p90TrophyUsd)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-[var(--ink)]">
                        {mult.toFixed(2)}x
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}

export default AuctionProvenancePanel;
