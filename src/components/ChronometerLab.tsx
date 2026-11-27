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
  const chartH = 220;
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
      className="border-t border-[var(--border)] bg-[var(--bg-subtle)] py-14 lg:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <p className="font-mono-tech text-[11px] font-semibold tracking-[0.22em] text-[var(--gold)] uppercase">
              {copy.labBadge}
            </p>
            <h2 className="mt-2 font-serif-luxury text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">
              {copy.labTitle}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
              {copy.labSubtitle}
            </p>
          </div>

          <div
            data-testid="cosc-status-badge"
            className={`inline-flex items-center gap-2 self-start rounded-full border px-4 py-2 font-mono-tech text-xs font-semibold tracking-wider lg:self-auto ${
              coscReport.coscCertified
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                : 'border-[var(--ruby)]/50 bg-[var(--ruby-soft)] text-[var(--ruby)]'
            }`}
          >
            <ShieldCheckIcon className="h-4 w-4" />
            <span>{coscReport.coscCertified ? copy.coscPass : copy.coscFail}</span>
          </div>
        </div>

        {/* Interactive Controls + KPI Strip */}
        <div className="mt-8 grid gap-4 lg:grid-cols-12">
          {/* Power Reserve & Crown Winding Control */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono-tech text-[11px] tracking-wider uppercase text-[var(--muted)]">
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
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--gold)]/60 bg-[var(--gold-soft)] px-3.5 py-2 font-mono-tech text-xs font-semibold text-[var(--gold-bright)] transition hover:bg-[var(--gold)] hover:text-[#08090c] active:scale-95"
              >
                <CrownWindIcon className="h-4 w-4" />
                <span>{copy.windCrownBtn}</span>
              </button>
            </div>

            <div className="mt-4">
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
              <div className="mt-1.5 flex justify-between font-mono-tech text-[10px] text-[var(--muted)]">
                <span>0h (Exhausted)</span>
                <span>{Math.round(calibre.powerReserveHours * 0.5)}h</span>
                <span>{calibre.powerReserveHours}h (Full Barrel)</span>
              </div>
            </div>

            {/* Thermal Chamber Selector */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-4">
              <span className="font-mono-tech text-[11px] tracking-wider uppercase text-[var(--muted)]">
                {copy.thermalChamberLabel}
              </span>
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-1">
                {TEMPS.map((temp) => {
                  const active = temperatureC === temp;
                  return (
                    <button
                      key={temp}
                      type="button"
                      onClick={() => onChangeTemperature(temp)}
                      className={`rounded-md px-3 py-1 font-mono-tech text-xs font-medium transition ${
                        active
                          ? 'bg-[var(--gold)] text-[#08090c]'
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

          {/* 4 Live COSC Metrics Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
            <div className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <p className="font-mono-tech text-[10px] tracking-wider uppercase text-[var(--muted)]">
                {copy.coscMeanRate}
              </p>
              <p className="mt-2 font-mono-tech text-2xl font-bold text-[var(--ink)]">
                {coscReport.meanDailyRate >= 0 ? '+' : ''}
                {coscReport.meanDailyRate.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--muted)]">s/d</span>
              </p>
              <p className="mt-2 font-mono-tech text-[10px] text-emerald-400">
                ISO 3159: -4.0 / +6.0
              </p>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <p className="font-mono-tech text-[10px] tracking-wider uppercase text-[var(--muted)]">
                {copy.coscVariation}
              </p>
              <p className="mt-2 font-mono-tech text-2xl font-bold text-[var(--ink)]">
                {coscReport.greatestVariation.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--muted)]">s/d</span>
              </p>
              <p className="mt-2 font-mono-tech text-[10px] text-[var(--muted)]">
                Limit &le; 5.00 s/d
              </p>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <p className="font-mono-tech text-[10px] tracking-wider uppercase text-[var(--muted)]">
                {copy.coscAmplitude}
              </p>
              <p className="mt-2 font-mono-tech text-2xl font-bold text-[var(--gold-bright)]">
                {coscReport.averageAmplitudeDeg.toFixed(0)}°
              </p>
              <p className="mt-2 font-mono-tech text-[10px] text-[var(--muted)]">
                Optimal 270°–315°
              </p>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <p className="font-mono-tech text-[10px] tracking-wider uppercase text-[var(--muted)]">
                {copy.coscBeatError}
              </p>
              <p className="mt-2 font-mono-tech text-2xl font-bold text-[var(--ink)]">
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
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-serif-luxury text-xl font-semibold text-[var(--ink)]">
                {copy.torqueChartTitle}
              </h3>
              <div className="flex items-center gap-4 font-mono-tech text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-[var(--gold)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--gold)]" />
                  {copy.torqueCurveLegendTorque}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--lume)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--lume)]" />
                  {copy.torqueCurveLegendAmp}
                </span>
              </div>
            </div>

            <div className="mt-4 w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="h-auto w-full"
                role="img"
                aria-label={copy.torqueChartTitle}
              >
                <defs>
                  <linearGradient id="chronosTorqueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#d4a373" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#d4a373" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid Lines */}
                {[0.25, 0.5, 0.75, 1].map((f) => {
                  const y = padT + plotH * (1 - f);
                  return (
                    <g key={f}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={padL + plotW}
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity="0.1"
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

                {/* Torque Fill & Line */}
                <path d={torqueArea} fill="url(#chronosTorqueFill)" />
                <path
                  d={torquePath}
                  fill="none"
                  stroke="#d4a373"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />

                {/* Balance Amplitude Line */}
                <path
                  d={ampPath}
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth="2"
                  strokeDasharray="5 3"
                  strokeLinejoin="round"
                />

                {/* Current Power-Reserve Vertical Cursor */}
                <line
                  x1={cursorX}
                  y1={padT}
                  x2={cursorX}
                  y2={padT + plotH}
                  stroke="#e11d48"
                  strokeWidth="1.5"
                />
                <circle
                  cx={cursorX}
                  cy={cursorAmpY}
                  r="4.5"
                  fill="#e11d48"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              </svg>
            </div>
          </div>

          {/* 6-Position COSC Audit Grid */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-5">
            <h3 className="font-serif-luxury text-xl font-semibold text-[var(--ink)]">
              {copy.coscPositionsTitle}
            </h3>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
              {coscReport.positions.map((pos) => (
                <div
                  key={pos.id}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-[11px] font-bold text-[var(--gold)]">
                      {pos.id}
                    </span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        pos.withinTolerance ? 'bg-emerald-400' : 'bg-[var(--ruby)]'
                      }`}
                    />
                  </div>
                  <p className="mt-1 truncate text-xs text-[var(--ink-secondary)]">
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

        {/* Live Chronograph Split-Lap Telemetry Table */}
        <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-serif-luxury text-xl font-semibold text-[var(--ink)]">
              {copy.lapsTitle}
            </h3>
            <span className="font-mono-tech text-xs text-[var(--muted)]">
              {laps.length} {language === 'vi' ? 'vòng ghi nhận' : 'recorded'}
            </span>
          </div>

          {laps.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--muted)]">{copy.lapsEmpty}</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left font-mono-tech text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                    <th className="py-2 pr-4">{copy.lapColNum}</th>
                    <th className="py-2 pr-4">{copy.lapColSplit}</th>
                    <th className="py-2 pr-4">{copy.lapColTotal}</th>
                    <th className="py-2 text-right">{copy.lapColTachy}</th>
                  </tr>
                </thead>
                <tbody>
                  {laps.slice(0, 8).map((lap) => (
                    <tr
                      key={lap.lapNumber}
                      className="border-b border-[var(--border)]/50 text-[var(--ink)]"
                    >
                      <td className="py-2 pr-4 font-semibold text-[var(--gold)]">
                        #{String(lap.lapNumber).padStart(2, '0')}
                      </td>
                      <td className="py-2 pr-4">+{formatChronoTime(lap.splitMs)}</td>
                      <td className="py-2 pr-4 text-[var(--ink-secondary)]">
                        {formatChronoTime(lap.cumulativeMs)}
                      </td>
                      <td className="py-2 text-right">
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
