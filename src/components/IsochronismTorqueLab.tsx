import { useMemo, useState } from 'react';
import {
  COSC_RATE_MAX_SD,
  COSC_RATE_MIN_SD,
  ISOCHRONISM_RESERVE_HOURS,
  runIsochronismSimulation,
  sampleSeriesAtHour,
} from '../engines/isochronismEngine';
import type {
  BarrelArchitectureId,
  CalibreId,
  HairspringAlloyId,
  Language,
  MagneticFieldGauss,
  ThermalChamberC,
} from '../types/horology';
import { MagnetIcon, ShieldCheckIcon } from './Icons';

interface IsochronismTorqueLabProps {
  calibreId: CalibreId;
  language: Language;
}

const TEMPS: ThermalChamberC[] = [8, 23, 38];
const GAUSS_LEVELS: MagneticFieldGauss[] = [0, 1000, 15000];

const COPY = {
  en: {
    badge: '72-HOUR BARREL ISOCHRONISM & ANTI-MAGNETIC LAB',
    title: 'Twin-Barrel Constant-Force Remontoir & Magnetic Shock Lab',
    subtitle:
      'Compare 72-hour mainspring torque discharge, balance wheel amplitude (315° to 225°), and daily rate drift between Standard Single Barrel and Chronos Twin-Barrel Constant-Force Remontoir across COSC thermal shock (8°C / 23°C / 38°C) and MRI magnetic fields (0 / 1,000 / 15,000 Gauss).',
    archLabel: 'Barrel Powertrain Architecture',
    archTwin: 'Chronos Twin-Barrel Remontoir',
    archSingle: 'Standard Single Barrel',
    springLabel: 'Hairspring Metallurgy',
    springSilicon: 'Silicon Si14 (Diamagnetic)',
    springNivarox: 'Nivarox-1 (Ferromagnetic)',
    tempLabel: 'COSC Thermal Chamber',
    gaussLabel: 'Magnetic Field Exposure (ISO 764 / METAS)',
    hourCursorLabel: '72-Hour Reserve Inspection Cursor',
    chartTitle: 'Dual-Axis 72-Hour Rate Deviation & Balance Amplitude Telemetry',
    legendTwinRate: 'Twin-Barrel Rate (s/d)',
    legendSingleRate: 'Single-Barrel Rate (s/d)',
    legendAmp: 'Active Amplitude (°)',
    legendCorridor: 'COSC -4 / +6 s/d Corridor',
    kpiMeanRate: '72h Mean Daily Rate',
    kpiMinAmp: 'Minimum Amplitude (72h)',
    kpiTorqueDrop: '72h Torque Roll-Off',
    kpiStability: 'Remontoir Stability Gain',
    cursorCompareTitle: 'Instantaneous Comparison at Inspected Reserve Hour',
    colMetric: 'Telemetry Metric',
    colTwin: 'Chronos Twin-Barrel',
    colSingle: 'Standard Single Barrel',
    rowTorque: 'Mainspring Torque',
    rowAmp: 'Balance Amplitude',
    rowRate: 'Daily Rate Deviation',
    rowCosc: 'Full 72h COSC Verdict',
    checkCorridor: '72h COSC Corridor',
    checkAmplitude: 'Amp >= 225°',
    checkSpread: 'Spread <= 5.0 s/d',
    checkMagnetic: 'Magnetic <= 2.0 s/d',
    pass: 'PASS',
    fail: 'FAIL',
  },
  vi: {
    badge: 'PHÒNG LAB ĐẲNG THỜI Ổ CÓT KÉP 72 GIỜ & KHÁNG TỪ',
    title: 'Ổ Cót Kép Remontoir Hằng Lực & Kiểm Định Sốc Từ Trường',
    subtitle:
      'Đối chiếu mô-men dây cót 72 giờ, biên độ bánh lắc (315° xuống 225°) và sai số ngày giữa Ổ Cót Đơn chuẩn với Ổ Cót Kép Hằng Lực Chronos dưới sốc nhiệt COSC (8°C / 23°C / 38°C) và từ trường 0 / 1.000 / 15.000 Gauss.',
    archLabel: 'Kiến Trúc Truyền Động Ổ Cót',
    archTwin: 'Ổ Cót Kép Remontoir Chronos',
    archSingle: 'Ổ Cót Đơn Tiêu Chuẩn',
    springLabel: 'Vật Liệu Dây Tóc Bánh Lắc',
    springSilicon: 'Silicon Si14 (Kháng Từ)',
    springNivarox: 'Nivarox-1 (Hợp Kim Sắt Từ)',
    tempLabel: 'Buồng Sốc Nhiệt COSC',
    gaussLabel: 'Cường Độ Từ Trường (ISO 764 / METAS)',
    hourCursorLabel: 'Con Trỏ Kiểm Định Chu Kỳ Trữ Cót 72 Giờ',
    chartTitle: 'Đồ Thị Trục Kép Sai Số Ngày (s/d) & Biên Độ Bánh Lắc (°) 0h–72h',
    legendTwinRate: 'Sai Số Ổ Cót Kép (s/d)',
    legendSingleRate: 'Sai Số Ổ Cót Đơn (s/d)',
    legendAmp: 'Biên Độ Đang Chọn (°)',
    legendCorridor: 'Hành Lang COSC -4 / +6 s/d',
    kpiMeanRate: 'Sai Số Trung Bình 72h',
    kpiMinAmp: 'Biên Độ Thấp Nhất (72h)',
    kpiTorqueDrop: 'Suy Giảm Mô-Men 72h',
    kpiStability: 'Độ Ổn Định Remontoir',
    cursorCompareTitle: 'So Sánh Trực Tiếp Tại Mốc Giờ Kiểm Định',
    colMetric: 'Thông Số Đo',
    colTwin: 'Ổ Cót Kép Chronos',
    colSingle: 'Ổ Cót Đơn Chuẩn',
    rowTorque: 'Mô-Men Dây Cót',
    rowAmp: 'Biên Độ Bánh Lắc',
    rowRate: 'Sai Số Ngày',
    rowCosc: 'Kết Luận 72h COSC',
    checkCorridor: 'Hành Lang 72h COSC',
    checkAmplitude: 'Biên Độ >= 225°',
    checkSpread: 'Độ Trải <= 5.0 s/d',
    checkMagnetic: 'Kháng Từ <= 2.0 s/d',
    pass: 'ĐẠT',
    fail: 'KHÔNG ĐẠT',
  },
} as const;

export function IsochronismTorqueLab({
  calibreId,
  language,
}: IsochronismTorqueLabProps) {
  const [architecture, setArchitecture] =
    useState<BarrelArchitectureId>('twin-barrel-remontoir');
  const [hairspringAlloy, setHairspringAlloy] =
    useState<HairspringAlloyId>('silicon-si14');
  const [temperatureC, setTemperatureC] = useState<ThermalChamberC>(23);
  const [magneticFieldGauss, setMagneticFieldGauss] =
    useState<MagneticFieldGauss>(0);
  const [inspectionHour, setInspectionHour] = useState<number>(36);

  const t = COPY[language];

  const report = useMemo(
    () =>
      runIsochronismSimulation({
        calibreId,
        barrelArchitecture: architecture,
        temperatureC,
        magneticFieldGauss,
        hairspringAlloy,
        inspectionHour,
      }),
    [
      calibreId,
      architecture,
      temperatureC,
      magneticFieldGauss,
      hairspringAlloy,
      inspectionHour,
    ],
  );

  const twinAtCursor = useMemo(
    () => sampleSeriesAtHour(report.twinBarrelSeries, inspectionHour),
    [report.twinBarrelSeries, inspectionHour],
  );
  const singleAtCursor = useMemo(
    () => sampleSeriesAtHour(report.singleBarrelSeries, inspectionHour),
    [report.singleBarrelSeries, inspectionHour],
  );

  const activeSeries =
    architecture === 'twin-barrel-remontoir'
      ? report.twinBarrelSeries
      : report.singleBarrelSeries;
  const activeAtCursor =
    architecture === 'twin-barrel-remontoir' ? twinAtCursor : singleAtCursor;

  // Dual-Axis SVG Chart Geometry
  const chartW = 720;
  const chartH = 304;
  const padL = 54;
  const padR = 54;
  const padT = 22;
  const padB = 38;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  // Dynamic Rate Y-Axis bounds so extreme 15,000 G Nivarox spikes remain legible above COSC corridor
  const allRates = [
    ...report.twinBarrelSeries.map((p) => p.rateSecPerDay),
    ...report.singleBarrelSeries.map((p) => p.rateSecPerDay),
  ];
  const rateMin = Math.min(-10, Math.floor(Math.min(...allRates) - 2));
  const rateMax = Math.max(10, Math.ceil(Math.max(...allRates) + 3));

  const ampMin = 150;
  const ampMax = 325;

  const toX = (hour: number) =>
    padL + (hour / ISOCHRONISM_RESERVE_HOURS) * plotW;
  const toRateY = (rate: number) =>
    padT + plotH - ((rate - rateMin) / (rateMax - rateMin)) * plotH;
  const toAmpY = (amp: number) =>
    padT + plotH - ((Math.max(ampMin, Math.min(ampMax, amp)) - ampMin) / (ampMax - ampMin)) * plotH;

  const twinRatePath = report.twinBarrelSeries
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.hour).toFixed(1)},${toRateY(p.rateSecPerDay).toFixed(1)}`)
    .join(' ');
  const singleRatePath = report.singleBarrelSeries
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.hour).toFixed(1)},${toRateY(p.rateSecPerDay).toFixed(1)}`)
    .join(' ');
  const activeAmpPath = activeSeries
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.hour).toFixed(1)},${toAmpY(p.amplitudeDeg).toFixed(1)}`)
    .join(' ');
  const activeAmpArea = `${activeAmpPath} L${toX(ISOCHRONISM_RESERVE_HOURS).toFixed(1)},${(padT + plotH).toFixed(1)} L${padL},${(padT + plotH).toFixed(1)} Z`;

  const coscTopY = toRateY(COSC_RATE_MAX_SD);
  const coscBottomY = toRateY(COSC_RATE_MIN_SD);
  const zeroRateY = toRateY(0);
  const cursorX = toX(inspectionHour);
  const cursorRateY = toRateY(activeAtCursor.rateSecPerDay);
  const cursorAmpY = toAmpY(activeAtCursor.amplitudeDeg);

  const rateTicks =
    rateMax > 18
      ? [rateMin, -4, 6, Math.round(rateMax * 0.55), rateMax]
      : [rateMin, -4, 0, 6, rateMax];
  const ampTicks = [160, 225, 270, 315];

  return (
    <section
      id="isochronism-lab"
      data-testid="isochronism-lab"
      className="scroll-mt-28 border-t border-[var(--border)] bg-[var(--bg)] py-16 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Centered Geneva Observatory Monograph Header */}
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
            <div
              data-testid="iso-cosc-badge"
              className={`inline-flex items-center gap-2 rounded-[2px] border px-4 py-2 font-mono-tech text-[11px] font-semibold tracking-[0.2em] uppercase transition ${
                report.activeSummary.coscMasterCertified
                  ? 'border-[var(--pass-border)] bg-[var(--pass-bg)] text-[var(--pass-ink)]'
                  : 'border-[var(--ruby)]/75 bg-[var(--ruby-soft)] text-[var(--ruby)]'
              }`}
            >
              <ShieldCheckIcon className="h-4 w-4 shrink-0" />
              <span>{report.activeSummary.statusBadge}</span>
            </div>

            <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono-tech text-[10.5px] font-semibold tracking-[0.14em] text-[var(--gold-text)] uppercase">
              {report.calibreCode} &bull; {magneticFieldGauss.toLocaleString('en-US')} G &bull; {temperatureC}°C
            </span>
          </div>
        </div>

        {/* Control Deck + 4 Live Telemetry Plaques */}
        <div className="mt-10 grid gap-5 lg:grid-cols-12">
          {/* Left 5 Columns: Interactive Environmental & Metallurgy Controls */}
          <div className="maison-folio space-y-4 rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-5 sm:p-6 lg:col-span-5">
            {/* 1. Barrel Architecture Switch */}
            <div>
              <p className="font-mono-tech text-[10px] font-semibold tracking-[0.18em] uppercase text-[var(--muted)]">
                {t.archLabel}
              </p>
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <button
                  type="button"
                  data-testid="iso-arch-twin"
                  onClick={() => setArchitecture('twin-barrel-remontoir')}
                  className={`rounded-[2px] border px-3 py-2 text-left font-mono-tech text-[10.5px] font-semibold transition ${
                    architecture === 'twin-barrel-remontoir'
                      ? 'border-[#b58931] bg-[#0d2b20] text-[#f7f3eb]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)]'
                  }`}
                >
                  {t.archTwin}
                </button>
                <button
                  type="button"
                  data-testid="iso-arch-single"
                  onClick={() => setArchitecture('single-barrel')}
                  className={`rounded-[2px] border px-3 py-2 text-left font-mono-tech text-[10.5px] font-semibold transition ${
                    architecture === 'single-barrel'
                      ? 'border-[#b58931] bg-[#0d2b20] text-[#f7f3eb]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)]'
                  }`}
                >
                  {t.archSingle}
                </button>
              </div>
            </div>

            {/* 2. Hairspring Alloy Switch (Silicon Si14 vs Nivarox-1) */}
            <div className="border-t border-[var(--border)] pt-3.5">
              <p className="font-mono-tech text-[10px] font-semibold tracking-[0.18em] uppercase text-[var(--muted)]">
                {t.springLabel}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="iso-spring-silicon"
                  onClick={() => setHairspringAlloy('silicon-si14')}
                  className={`rounded-[2px] border px-2.5 py-2 text-left font-mono-tech text-[10.5px] font-semibold transition ${
                    hairspringAlloy === 'silicon-si14'
                      ? 'border-[#b58931] bg-[#0d2b20] text-[#ebd39c]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)]'
                  }`}
                >
                  {t.springSilicon}
                </button>
                <button
                  type="button"
                  data-testid="iso-spring-nivarox"
                  onClick={() => setHairspringAlloy('nivarox-1')}
                  className={`rounded-[2px] border px-2.5 py-2 text-left font-mono-tech text-[10.5px] font-semibold transition ${
                    hairspringAlloy === 'nivarox-1'
                      ? 'border-[#b58931] bg-[#0d2b20] text-[#ebd39c]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)]'
                  }`}
                >
                  {t.springNivarox}
                </button>
              </div>
            </div>

            {/* 3. Magnetic Field Exposure (0 / 1,000 / 15,000 Gauss) */}
            <div className="border-t border-[var(--border)] pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold tracking-[0.16em] uppercase text-[var(--muted)]">
                  <MagnetIcon className="h-3.5 w-3.5 text-[var(--gold)]" />
                  <span>{t.gaussLabel}</span>
                </span>
                <span className="font-mono-tech text-[10.5px] font-bold text-[var(--ink)]">
                  {report.magneticRatePerturbationSecPerDay >= 0 ? '+' : ''}
                  {report.magneticRatePerturbationSecPerDay.toFixed(2)} s/d
                </span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {GAUSS_LEVELS.map((g) => {
                  const active = magneticFieldGauss === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      data-testid={`iso-gauss-${g}`}
                      onClick={() => setMagneticFieldGauss(g)}
                      className={`rounded-[2px] border px-2 py-2 font-mono-tech text-[10.5px] font-semibold transition ${
                        active
                          ? g === 15000 && hairspringAlloy === 'nivarox-1'
                            ? 'border-[var(--ruby)] bg-[var(--ruby)] text-white'
                            : 'border-[#b58931] bg-[#0d2b20] text-[#f7f3eb]'
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)]'
                      }`}
                    >
                      {g === 0 ? '0 G' : `${g.toLocaleString('en-US')} G`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. COSC Thermal Chamber (8 / 23 / 38 C) */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3.5">
              <span className="font-mono-tech text-[10px] font-semibold tracking-[0.16em] uppercase text-[var(--muted)]">
                {t.tempLabel}
              </span>
              <div className="inline-flex rounded-[2px] border border-[var(--border)] bg-[var(--bg)] p-0.5">
                {TEMPS.map((temp) => {
                  const active = temperatureC === temp;
                  return (
                    <button
                      key={temp}
                      type="button"
                      data-testid={`iso-temp-${temp}`}
                      onClick={() => setTemperatureC(temp)}
                      className={`rounded-[1px] px-3 py-1 font-mono-tech text-xs font-semibold transition ${
                        active
                          ? 'bg-[#0d2b20] text-[#ebd39c]'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {temp}°C
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5. 0h -> 72h Inspection Cursor Slider */}
            <div className="border-t border-[var(--border)] pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="iso-hour-slider"
                  className="font-mono-tech text-[10px] font-semibold tracking-[0.16em] uppercase text-[var(--muted)]"
                >
                  {t.hourCursorLabel}
                </label>
                <span className="font-mono-tech text-xs font-bold text-[var(--gold-text)]">
                  T+{inspectionHour}h ({(ISOCHRONISM_RESERVE_HOURS - inspectionHour)}h left)
                </span>
              </div>
              <input
                id="iso-hour-slider"
                data-testid="iso-hour-slider"
                type="range"
                min={0}
                max={ISOCHRONISM_RESERVE_HOURS}
                step={3}
                value={inspectionHour}
                onChange={(e) => setInspectionHour(Number(e.target.value))}
                className="horology-slider mt-2"
              />
              <div className="mt-1 flex justify-between font-mono-tech text-[9.5px] text-[var(--muted)]">
                <span>0h (Full Wind)</span>
                <span>36h (Mid Plateau)</span>
                <span>72h (Reserve End)</span>
              </div>
            </div>
          </div>

          {/* Right 7 Columns: Dual-Axis SVG Chart + 4 KPI Plaques */}
          <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">
            {/* 4 Live KPI Plaques */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="maison-folio rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-4">
                <p className="font-mono-tech text-[9.5px] tracking-[0.14em] uppercase text-[var(--muted)]">
                  {t.kpiMeanRate}
                </p>
                <p
                  data-testid="iso-mean-rate"
                  className={`mt-2 font-mono-tech text-xl font-bold ${
                    report.checks.meanRatePass ? 'text-[var(--ink)]' : 'text-[var(--ruby)]'
                  }`}
                >
                  {report.activeSummary.meanRateSecPerDay >= 0 ? '+' : ''}
                  {report.activeSummary.meanRateSecPerDay.toFixed(2)}
                  <span className="ml-1 text-[11px] font-normal text-[var(--muted)]">s/d</span>
                </p>
                <p className="mt-1 font-mono-tech text-[9.5px] text-[var(--muted)]">
                  Spread {report.activeSummary.rateSpreadSecPerDay.toFixed(2)} s/d
                </p>
              </div>

              <div className="maison-folio rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-4">
                <p className="font-mono-tech text-[9.5px] tracking-[0.14em] uppercase text-[var(--muted)]">
                  {t.kpiMinAmp}
                </p>
                <p
                  data-testid="iso-min-amp"
                  className={`mt-2 font-mono-tech text-xl font-bold ${
                    report.checks.amplitudePass ? 'text-[var(--gold-text)]' : 'text-[var(--ruby)]'
                  }`}
                >
                  {report.activeSummary.minAmplitudeDeg.toFixed(0)}°
                </p>
                <p className="mt-1 font-mono-tech text-[9.5px] text-[var(--muted)]">
                  Peak {report.activeSummary.peakAmplitudeDeg.toFixed(0)}°
                </p>
              </div>

              <div className="maison-folio rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-4">
                <p className="font-mono-tech text-[9.5px] tracking-[0.14em] uppercase text-[var(--muted)]">
                  {t.kpiTorqueDrop}
                </p>
                <p
                  data-testid="iso-torque-drop"
                  className="mt-2 font-mono-tech text-xl font-bold text-[var(--ink)]"
                >
                  -{report.activeSummary.torqueDropPct.toFixed(1)}%
                </p>
                <p className="mt-1 font-mono-tech text-[9.5px] text-[var(--muted)]">
                  {report.activeSummary.peakTorqueNmm.toFixed(1)} &rarr; {report.activeSummary.endTorqueNmm.toFixed(1)} N·mm
                </p>
              </div>

              <div className="maison-folio rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-4">
                <p className="font-mono-tech text-[9.5px] tracking-[0.14em] uppercase text-[var(--muted)]">
                  {t.kpiStability}
                </p>
                <p className="mt-2 font-mono-tech text-xl font-bold text-[var(--pass-inline)]">
                  +{report.isochronismStabilityGainPct.toFixed(0)}%
                </p>
                <p className="mt-1 font-mono-tech text-[9.5px] text-[var(--muted)]">
                  vs Single Barrel
                </p>
              </div>
            </div>

            {/* Interactive SVG Dual-Axis Amplitude & Rate Drift Chart */}
            <div className="maison-folio rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <h3 className="font-serif-luxury text-2xl font-semibold text-[var(--ink)]">
                  {t.chartTitle}
                </h3>
                <div className="flex flex-wrap items-center gap-3 font-mono-tech text-[10px]">
                  <span className="inline-flex items-center gap-1.5 text-[var(--pass-inline)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--pass-inline)]" />
                    {t.legendTwinRate}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--ruby)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--ruby)]" />
                    {t.legendSingleRate}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--gold-text)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--gold)]" />
                    {t.legendAmp}
                  </span>
                </div>
              </div>

              <div className="mt-4 w-full overflow-hidden">
                <svg
                  data-testid="iso-svg-chart"
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="h-auto w-full"
                  role="img"
                  aria-label={t.chartTitle}
                >
                  <defs>
                    <linearGradient id="isoAmpGoldFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#b58931" stopOpacity="0.18" />
                      <stop offset="100%" stopColor="#b58931" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {/* Green COSC -4/+6 s/day Tolerance Corridor */}
                  <rect
                    data-testid="iso-cosc-corridor"
                    x={padL}
                    y={Math.min(coscTopY, coscBottomY)}
                    width={plotW}
                    height={Math.max(4, Math.abs(coscBottomY - coscTopY))}
                    fill="#0f5c3f"
                    fillOpacity="0.13"
                  />
                  <line
                    x1={padL}
                    y1={coscTopY}
                    x2={padL + plotW}
                    y2={coscTopY}
                    stroke="#0f5c3f"
                    strokeOpacity="0.7"
                    strokeDasharray="4 4"
                    strokeWidth="1.2"
                  />
                  <line
                    x1={padL}
                    y1={coscBottomY}
                    x2={padL + plotW}
                    y2={coscBottomY}
                    stroke="#0f5c3f"
                    strokeOpacity="0.7"
                    strokeDasharray="4 4"
                    strokeWidth="1.2"
                  />
                  <text
                    x={padL + 8}
                    y={coscTopY + 13}
                    fill="var(--pass-inline)"
                    fontSize="9.5"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {t.legendCorridor}
                  </text>

                  {/* Zero Reference Line */}
                  <line
                    x1={padL}
                    y1={zeroRateY}
                    x2={padL + plotW}
                    y2={zeroRateY}
                    stroke="var(--border-strong)"
                    strokeOpacity="0.65"
                    strokeWidth="1"
                  />

                  {/* Left Y-Axis: Daily Rate (s/d) */}
                  {rateTicks.map((r) => {
                    const y = toRateY(r);
                    return (
                      <g key={`r-${r}`}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={padL + plotW}
                          y2={y}
                          stroke="var(--border-strong)"
                          strokeOpacity="0.28"
                          strokeDasharray="2 5"
                        />
                        <text
                          x={padL - 8}
                          y={y + 3}
                          textAnchor="end"
                          fill="var(--muted)"
                          fontSize="9.5"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {r > 0 ? `+${r}` : r}s
                        </text>
                      </g>
                    );
                  })}

                  {/* Right Y-Axis: Amplitude (deg) */}
                  {ampTicks.map((deg) => {
                    const y = toAmpY(deg);
                    return (
                      <text
                        key={`a-${deg}`}
                        x={padL + plotW + 8}
                        y={y + 3}
                        textAnchor="start"
                        fill="var(--gold-text)"
                        fontSize="9.5"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {deg}°
                      </text>
                    );
                  })}

                  {/* X-Axis Hours (0h -> 72h) */}
                  {[0, 12, 24, 36, 48, 60, 72].map((hr) => (
                    <text
                      key={hr}
                      x={toX(hr)}
                      y={chartH - 12}
                      textAnchor="middle"
                      fill="var(--muted)"
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {hr}h
                    </text>
                  ))}

                  {/* Active Amplitude Curve (Gold) */}
                  <path d={activeAmpArea} fill="url(#isoAmpGoldFill)" />
                  <path
                    d={activeAmpPath}
                    fill="none"
                    stroke="var(--gold)"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />

                  {/* Standard Single-Barrel Rate Curve (Ruby Dashed) */}
                  <path
                    data-testid="iso-single-rate-path"
                    d={singleRatePath}
                    fill="none"
                    stroke="var(--ruby)"
                    strokeWidth={architecture === 'single-barrel' ? '2.7' : '1.7'}
                    strokeDasharray="6 4"
                    strokeOpacity={architecture === 'single-barrel' ? '1' : '0.68'}
                    strokeLinejoin="round"
                  />

                  {/* Chronos Twin-Barrel Remontoir Rate Curve (Racing Emerald Solid) */}
                  <path
                    data-testid="iso-twin-rate-path"
                    d={twinRatePath}
                    fill="none"
                    stroke="var(--pass-inline)"
                    strokeWidth={architecture === 'twin-barrel-remontoir' ? '2.8' : '1.7'}
                    strokeOpacity={architecture === 'twin-barrel-remontoir' ? '1' : '0.65'}
                    strokeLinejoin="round"
                  />

                  {/* Vertical Inspection Hour Cursor */}
                  <line
                    x1={cursorX}
                    y1={padT}
                    x2={cursorX}
                    y2={padT + plotH}
                    stroke="var(--ink)"
                    strokeOpacity="0.45"
                    strokeDasharray="3 3"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx={cursorX}
                    cy={cursorRateY}
                    r="4.5"
                    fill={report.activeSummary.coscMasterCertified ? '#0f5c3f' : '#a61b38'}
                    stroke="var(--surface)"
                    strokeWidth="1.8"
                  />
                  <circle
                    cx={cursorX}
                    cy={cursorAmpY}
                    r="3.8"
                    fill="#b58931"
                    stroke="var(--surface)"
                    strokeWidth="1.6"
                  />
                </svg>
              </div>

              {/* 4 Compact Certification Gate Chips */}
              <div className="mt-3 grid grid-cols-2 gap-1.5 font-mono-tech text-[9.5px] sm:grid-cols-4">
                {[
                  { label: t.checkCorridor, ok: report.checks.corridorPass },
                  { label: t.checkAmplitude, ok: report.checks.amplitudePass },
                  { label: t.checkSpread, ok: report.checks.spreadPass },
                  { label: t.checkMagnetic, ok: report.checks.magneticPass },
                ].map((chk) => (
                  <div
                    key={chk.label}
                    className={`rounded-[2px] border px-2 py-1.5 text-center font-semibold ${
                      chk.ok
                        ? 'border-[var(--pass-border)] bg-[var(--gold-soft)] text-[var(--pass-inline)]'
                        : 'border-[var(--ruby)]/60 bg-[var(--ruby-soft)] text-[var(--ruby)]'
                    }`}
                  >
                    {chk.label}: {chk.ok ? t.pass : t.fail}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Side-by-Side Architecture Telemetry Ledger at Selected Hour */}
        <div className="maison-folio mt-6 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
            <h3 className="font-serif-luxury text-2xl font-semibold text-[var(--ink)]">
              {t.cursorCompareTitle} (T+{inspectionHour}h)
            </h3>
            <span className="font-mono-tech text-[10.5px] font-semibold text-[var(--gold-text)]">
              {hairspringAlloy === 'silicon-si14' ? 'SI14 DIAMAGNETIC' : 'NIVAROX-1 ALLOY'} &bull; {magneticFieldGauss.toLocaleString('en-US')} G
            </span>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[460px] border-collapse text-left font-mono-tech text-xs">
              <thead>
                <tr className="border-b border-[var(--gold)]/50 text-[var(--muted)] uppercase">
                  <th className="py-2.5 pr-4 font-semibold">{t.colMetric}</th>
                  <th className="py-2.5 pr-4 font-semibold text-[var(--pass-inline)]">{t.colTwin}</th>
                  <th className="py-2.5 text-right font-semibold text-[var(--ruby)]">{t.colSingle}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/65">
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">{t.rowTorque}</td>
                  <td className="py-2.5 pr-4 font-bold text-[var(--ink)]">
                    {twinAtCursor.torqueNmm.toFixed(2)} N·mm
                  </td>
                  <td className="py-2.5 text-right font-semibold text-[var(--ink-secondary)]">
                    {singleAtCursor.torqueNmm.toFixed(2)} N·mm
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">{t.rowAmp}</td>
                  <td className="py-2.5 pr-4 font-bold text-[var(--gold-text)]">
                    {twinAtCursor.amplitudeDeg.toFixed(1)}°
                  </td>
                  <td className="py-2.5 text-right font-semibold text-[var(--ink-secondary)]">
                    {singleAtCursor.amplitudeDeg.toFixed(1)}°
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">{t.rowRate}</td>
                  <td className="py-2.5 pr-4 font-bold text-[var(--ink)]">
                    {twinAtCursor.rateSecPerDay >= 0 ? '+' : ''}
                    {twinAtCursor.rateSecPerDay.toFixed(2)} s/d
                  </td>
                  <td className="py-2.5 text-right font-semibold text-[var(--ink-secondary)]">
                    {singleAtCursor.rateSecPerDay >= 0 ? '+' : ''}
                    {singleAtCursor.rateSecPerDay.toFixed(2)} s/d
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">{t.rowCosc}</td>
                  <td className="py-2.5 pr-4">
                    <span
                      className={`inline-flex rounded-[2px] border px-2 py-0.5 text-[10px] font-bold ${
                        report.twinBarrelSummary.coscMasterCertified
                          ? 'border-[var(--pass-border)] bg-[var(--pass-bg)] text-[var(--pass-ink)]'
                          : 'border-[var(--ruby)]/60 bg-[var(--ruby-soft)] text-[var(--ruby)]'
                      }`}
                    >
                      {report.twinBarrelSummary.statusBadge}
                    </span>
                  </td>
                  <td className="py-2.5 text-right">
                    <span
                      className={`inline-flex rounded-[2px] border px-2 py-0.5 text-[10px] font-bold ${
                        report.singleBarrelSummary.coscMasterCertified
                          ? 'border-[var(--pass-border)] bg-[var(--pass-bg)] text-[var(--pass-ink)]'
                          : 'border-[var(--ruby)]/60 bg-[var(--ruby-soft)] text-[var(--ruby)]'
                      }`}
                    >
                      {report.singleBarrelSummary.statusBadge}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}

export default IsochronismTorqueLab;
