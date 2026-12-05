import { useMemo } from 'react';
import { getCalibreById } from '../data/horologyCatalog';
import type { I18nCopy } from '../data/i18n';
import {
  computeBarrelTorqueCurve,
  formatChronoTime,
} from '../engines/horologyEngine';
import type {
  CalibreId,
  ChronographLap,
  CoscAuditReport,
  Language,
  ThermalChamberC,
} from '../types/horology';
import { CrownWindIcon, ShieldCheckIcon } from './Icons';

interface ChronometerLabProps {
  calibreId: CalibreId;
  powerReserveHours: number;
  onChangePowerReserve: (hours: number) => void;
  onWindCrown: () => void;
  temperatureC: ThermalChamberC;
  onChangeTemperature: (temp: ThermalChamberC) => void;
  coscReport: CoscAuditReport;
  laps: ChronographLap[];
  language: Language;
  copy: I18nCopy;
}

const TEMPS: ThermalChamberC[] = [8, 23, 38];

export function ChronometerLab({
  calibreId,
  powerReserveHours,
  onChangePowerReserve,
  onWindCrown,
  temperatureC,
  onChangeTemperature,
  coscReport,
  laps,
  language,
  copy,
}: ChronometerLabProps) {
  const calibre = getCalibreById(calibreId);
  const curve = useMemo(() => computeBarrelTorqueCurve(calibreId, 25), [calibreId]);

  // SVG Telemetry Chart Geometry
  const chartW = 620;
  const chartH = 224;
  const padL = 44;
  const padR = 44;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const maxTorque = calibre.nominalTorqueNmm * 1.1;
  const maxAmp = 330;

  const toX = (hoursElapsed: number) =>
    padL + (hoursElapsed / calibre.powerReserveHours) * plotW;
  const toTorqueY = (nmm: number) => padT + plotH - (nmm / maxTorque) * plotH;
  const toAmpY = (deg: number) => padT + plotH - (deg / maxAmp) * plotH;

  const torquePath = curve
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.hoursElapsed).toFixed(1)},${toTorqueY(pt.torqueNmm).toFixed(1)}`)
    .join(' ');

  const torqueArea = `${torquePath} L${toX(calibre.powerReserveHours).toFixed(1)},${(padT + plotH).toFixed(1)} L${padL},${(padT + plotH).toFixed(1)} Z`;

  const ampPath = curve
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.hoursElapsed).toFixed(1)},${toAmpY(pt.amplitudeDeg).toFixed(1)}`)
    .join(' ');

  const elapsedNow = Math.max(0, calibre.powerReserveHours - powerReserveHours);
  const cursorX = toX(elapsedNow);
  const cursorAmpY = toAmpY(coscReport.averageAmplitudeDeg);

  return (
    <section
      id="chronometer-lab"
      className="scroll-mt-28 border-t border-[var(--border)] bg-[var(--bg-subtle)] py-16 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Centered Geneva Observatory Monograph Header */}
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <span className="h-px w-8 bg-[var(--gold)] sm:w-12" aria-hidden="true" />
            <p className="font-mono-tech text-[10px] font-semibold tracking-[0.26em] text-[var(--gold-text)] uppercase">
              {copy.labBadge}
            </p>
            <span className="h-px w-8 bg-[var(--gold)] sm:w-12" aria-hidden="true" />
          </div>

          <h2 className="mt-3 font-serif-luxury text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-5xl">
            {copy.labTitle}
          </h2>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
            {copy.labSubtitle}
          </p>

          <div
            data-testid="cosc-status-badge"
            className={`mt-5 inline-flex items-center gap-2 rounded-[2px] border px-4 py-2 font-mono-tech text-[11px] font-semibold tracking-[0.2em] uppercase ${
              coscReport.coscCertified
                ? 'border-[var(--pass-border)] bg-[var(--pass-bg)] text-[var(--pass-ink)]'
                : 'border-[var(--ruby)]/60 bg-[var(--ruby-soft)] text-[var(--ruby)]'
            }`}
          >
            <ShieldCheckIcon className="h-4 w-4" />
            <span>{coscReport.coscCertified ? copy.coscPass : copy.coscFail}</span>
          </div>
        </div>

        {/* Interactive Controls + KPI Strip */}
        <div className="mt-10 grid gap-5 lg:grid-cols-12">
          {/* Power Reserve & Crown Winding Control */}
          <div className="maison-folio rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-5 sm:p-6 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono-tech text-[10px] tracking-[0.18em] uppercase text-[var(--muted)]">
                  {copy.powerReserveLabel}
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span
                    data-testid="power-reserve-readout"
                    className="font-mono-tech text-2xl font-bold text-[var(--ink)]"
                  >
                    {powerReserveHours.toFixed(1)}h
                  </span>
                  <span className="font-mono-tech text-xs text-[var(--muted)]">
                    / {calibre.powerReserveHours}h ({coscReport.powerReservePct.toFixed(0)}%)
                  </span>
                </div>
              </div>

              <button
                type="button"
                data-testid="wind-crown-btn"
                onClick={onWindCrown}
                className="inline-flex items-center gap-2 rounded-[2px] border border-[#b58931] bg-[#0d2b20] px-3.5 py-2 font-mono-tech text-[11px] font-semibold tracking-wider text-[#f7f3eb] transition hover:bg-[#143d2e] active:scale-95"
              >
                <CrownWindIcon className="h-4 w-4 text-[#d8b263]" />
                <span>{copy.windCrownBtn}</span>
              </button>
            </div>

            <div className="mt-5">
              <input
                type="range"
                aria-label={copy.powerReserveLabel}
                min={0}
                max={calibre.powerReserveHours}
                step={0.5}
                value={powerReserveHours}
                onChange={(e) => onChangePowerReserve(Number(e.target.value))}
                className="horology-slider"
              />
              <div className="mt-2 flex justify-between font-mono-tech text-[10px] text-[var(--muted)]">
                <span>0h (Exhausted)</span>
                <span>{Math.round(calibre.powerReserveHours * 0.5)}h</span>
                <span>{calibre.powerReserveHours}h (Full Barrel)</span>
              </div>
            </div>

            {/* Thermal Chamber Selector */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-4">
              <span className="font-mono-tech text-[10px] tracking-[0.18em] uppercase text-[var(--muted)]">
                {copy.thermalChamberLabel}
              </span>
              <div className="inline-flex rounded-[2px] border border-[var(--border)] bg-[var(--bg)] p-0.5">
                {TEMPS.map((temp) => {
                  const active = temperatureC === temp;
                  return (
                    <button
                      key={temp}
                      type="button"
                      onClick={() => onChangeTemperature(temp)}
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
          </div>

          {/* 4 Live COSC Metrics Plaques */}
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:col-span-7">
            <div className="maison-folio flex flex-col justify-between rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-4 sm:p-5">
              <p className="font-mono-tech text-[9.5px] tracking-[0.16em] uppercase text-[var(--muted)]">
                {copy.coscMeanRate}
              </p>
              <p className="mt-3 font-mono-tech text-2xl font-bold text-[var(--ink)]">
                {coscReport.meanDailyRate >= 0 ? '+' : ''}
                {coscReport.meanDailyRate.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--muted)]">s/d</span>
              </p>
              <p className="mt-2 font-mono-tech text-[10px] font-medium text-[var(--pass-inline)]">
                ISO 3159: -4.0 / +6.0
              </p>
            </div>

            <div className="maison-folio flex flex-col justify-between rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-4 sm:p-5">
              <p className="font-mono-tech text-[9.5px] tracking-[0.16em] uppercase text-[var(--muted)]">
                {copy.coscVariation}
              </p>
              <p className="mt-3 font-mono-tech text-2xl font-bold text-[var(--ink)]">
                {coscReport.greatestVariation.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--muted)]">s/d</span>
              </p>
              <p className="mt-2 font-mono-tech text-[10px] text-[var(--muted)]">
                Limit &le; 5.00 s/d
              </p>
            </div>

            <div className="maison-folio flex flex-col justify-between rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-4 sm:p-5">
              <p className="font-mono-tech text-[9.5px] tracking-[0.16em] uppercase text-[var(--muted)]">
                {copy.coscAmplitude}
              </p>
              <p className="mt-3 font-mono-tech text-2xl font-bold text-[var(--gold-text)]">
                {coscReport.averageAmplitudeDeg.toFixed(0)}°
              </p>
              <p className="mt-2 font-mono-tech text-[10px] text-[var(--muted)]">
                Optimal 270°–315°
              </p>
            </div>

            <div className="maison-folio flex flex-col justify-between rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-4 sm:p-5">
              <p className="font-mono-tech text-[9.5px] tracking-[0.16em] uppercase text-[var(--muted)]">
                {copy.coscBeatError}
              </p>
              <p className="mt-3 font-mono-tech text-2xl font-bold text-[var(--ink)]">
                {coscReport.beatErrorMs.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--muted)]">ms</span>
              </p>
              <p className="mt-2 font-mono-tech text-[10px] text-[var(--muted)]">
                {calibre.frequencyVph.toLocaleString('en-US')} vph ({calibre.frequencyHz}Hz)
              </p>
            </div>
          </div>
        </div>

        {/* Main Lab Grid: SVG Torque/Amplitude Chart + 6-Position COSC Matrix */}
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Interactive SVG Barrel Torque & Isochronism Chart */}
          <div className="maison-folio rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3.5">
              <h3 className="font-serif-luxury text-2xl font-semibold text-[var(--ink)]">
                {copy.torqueChartTitle}
              </h3>
              <div className="flex items-center gap-4 font-mono-tech text-[10.5px]">
                <span className="inline-flex items-center gap-1.5 text-[var(--gold-text)]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: 'var(--chart-torque)' }}
                  />
                  {copy.torqueCurveLegendTorque}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--pass-inline)]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: 'var(--chart-amp)' }}
                  />
                  {copy.torqueCurveLegendAmp}
                </span>
              </div>
            </div>

            <div className="mt-5 w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="h-auto w-full"
                role="img"
                aria-label={copy.torqueChartTitle}
              >
                <defs>
                  <linearGradient id="chronosTorqueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#b58931" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#b58931" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Horizontal Archival Grid Lines */}
                {[0.25, 0.5, 0.75, 1].map((f) => {
                  const y = padT + plotH * (1 - f);
                  return (
                    <g key={f}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={padL + plotW}
                        y2={y}
                        stroke="var(--border-strong)"
                        strokeOpacity="0.45"
                        strokeDasharray="3 4"
                      />
                      <text
                        x={padL - 8}
                        y={y + 3}
                        textAnchor="end"
                        fill="var(--muted)"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {(maxTorque * f).toFixed(1)}
                      </text>
                      <text
                        x={padL + plotW + 8}
                        y={y + 3}
                        textAnchor="start"
                        fill="var(--muted)"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {Math.round(maxAmp * f)}°
                      </text>
                    </g>
                  );
                })}

                {/* X-Axis Hours Labels */}
                {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                  const hrs = Math.round(calibre.powerReserveHours * f);
                  const x = padL + plotW * f;
                  return (
                    <text
                      key={f}
                      x={x}
                      y={chartH - 10}
                      textAnchor="middle"
                      fill="var(--muted)"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {hrs}h
                    </text>
                  );
                })}

                {/* Torque Fill & Line (Brushed 18K Gold) */}
                <path d={torqueArea} fill="url(#chronosTorqueFill)" />
                <path
                  d={torquePath}
                  fill="none"
                  stroke="var(--chart-torque)"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />

                {/* Balance Amplitude Line (Geneva Racing Emerald) */}
                <path
                  d={ampPath}
                  fill="none"
                  stroke="var(--chart-amp)"
                  strokeWidth="2.1"
                  strokeDasharray="5 3"
                  strokeLinejoin="round"
                />

                {/* Current Power-Reserve Vertical Cursor (Swiss Watchmaker Ruby) */}
                <line
                  x1={cursorX}
                  y1={padT}
                  x2={cursorX}
                  y2={padT + plotH}
                  stroke="var(--chart-cursor)"
                  strokeWidth="1.5"
                />
                <circle
                  cx={cursorX}
                  cy={cursorAmpY}
                  r="4.5"
                  fill="var(--chart-cursor)"
                  stroke="var(--surface)"
                  strokeWidth="1.8"
                />
              </svg>
            </div>
          </div>

          {/* 6-Position COSC Audit Grid */}
          <div className="maison-folio rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 lg:col-span-5">
            <h3 className="border-b border-[var(--border)] pb-3.5 font-serif-luxury text-2xl font-semibold text-[var(--ink)]">
              {copy.coscPositionsTitle}
            </h3>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
              {coscReport.positions.map((pos) => (
                <div
                  key={pos.id}
                  className="rounded-[2px] border border-[var(--border)] bg-[var(--bg)] p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-[11px] font-bold tracking-wider text-[var(--gold-text)]">
                      {pos.id}
                    </span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        pos.withinTolerance ? 'bg-[var(--pass-inline)]' : 'bg-[var(--ruby)]'
                      }`}
                    />
                  </div>
                  <p className="mt-1 break-words text-xs leading-snug text-[var(--ink-secondary)]">
                    {language === 'vi' ? pos.labelVi : pos.labelEn}
                  </p>
                  <div className="mt-2 flex items-baseline justify-between font-mono-tech">
                    <span className="text-sm font-bold text-[var(--ink)]">
                      {pos.rateSecPerDay >= 0 ? '+' : ''}
                      {pos.rateSecPerDay.toFixed(2)}s
                    </span>
                    <span className="text-[11px] text-[var(--muted)]">
                      {pos.amplitudeDeg.toFixed(0)}°
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Live Chronograph Split-Lap Telemetry Ledger */}
        <div className="maison-folio mt-6 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h3 className="font-serif-luxury text-2xl font-semibold text-[var(--ink)]">
              {copy.lapsTitle}
            </h3>
            <span className="font-mono-tech text-xs text-[var(--gold-text)]">
              {laps.length} {language === 'vi' ? 'vòng ghi nhận' : 'recorded'}
            </span>
          </div>

          {laps.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--muted)]">{copy.lapsEmpty}</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left font-mono-tech text-xs">
                <thead>
                  <tr className="border-b border-[var(--gold)]/50 text-[var(--muted)] uppercase">
                    <th className="py-2.5 pr-4 font-semibold">{copy.lapColNum}</th>
                    <th className="py-2.5 pr-4 font-semibold">{copy.lapColSplit}</th>
                    <th className="py-2.5 pr-4 font-semibold">{copy.lapColTotal}</th>
                    <th className="py-2.5 text-right font-semibold">{copy.lapColTachy}</th>
                  </tr>
                </thead>
                <tbody>
                  {laps.slice(0, 8).map((lap) => (
                    <tr
                      key={lap.lapNumber}
                      className="border-b border-[var(--border)]/60 text-[var(--ink)]"
                    >
                      <td className="py-2.5 pr-4 font-semibold text-[var(--gold-text)]">
                        #{String(lap.lapNumber).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 pr-4">+{formatChronoTime(lap.splitMs)}</td>
                      <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">
                        {formatChronoTime(lap.cumulativeMs)}
                      </td>
                      <td className="py-2.5 text-right font-medium">
                        {lap.tachymeterKmh ? `${lap.tachymeterKmh} km/h` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default ChronometerLab;
