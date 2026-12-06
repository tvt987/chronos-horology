import { useEffect, useMemo, useRef, useState } from 'react';
import {
  clampFrameDelta,
  shouldRunRafLoop,
  subscribeReducedMotion,
} from '../utils/studioMotion';
import type { I18nCopy } from '../data/i18n';
import {
  TIMEGRAPHER_BOUNDS,
  TIMEGRAPHER_POSITIONS,
  computeAcousticImpulseEnvelope,
  computeTimegrapherReading,
  generateTimegrapherTraceSamples,
} from '../engines/timegrapherEngine';
import type {
  CalibreId,
  Language,
  ThermalChamberC,
  TimegrapherPosition,
} from '../types/horology';
import { ResetIcon, ShieldCheckIcon } from './Icons';

interface WatchmakerTimegrapherProps {
  calibreId: CalibreId;
  powerReserveHours: number;
  temperatureC: ThermalChamberC;
  language: Language;
  copy: I18nCopy;
  onBeatErrorChange?: (beatErrorMs: number) => void;
}

export function WatchmakerTimegrapher({
  calibreId,
  powerReserveHours,
  temperatureC,
  language,
  copy,
  onBeatErrorChange,
}: WatchmakerTimegrapherProps) {
  const [regulatorOffset, setRegulatorOffset] = useState<number>(0);
  const [beatErrorMs, setBeatErrorMs] = useState<number>(0.1);
  const [liftAngleDeg, setLiftAngleDeg] = useState<number>(52);
  const [position, setPosition] = useState<TimegrapherPosition>('DU');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const reading = useMemo(
    () =>
      computeTimegrapherReading({
        calibreId,
        regulatorOffsetSecPerDay: regulatorOffset,
        beatErrorMs,
        liftAngleDeg,
        position,
        powerReserveHours,
        temperatureC,
      }),
    [calibreId, regulatorOffset, beatErrorMs, liftAngleDeg, position, powerReserveHours, temperatureC],
  );

  // Sync live beat error into Web Audio escapement synthesizer when adjusted
  useEffect(() => {
    onBeatErrorChange?.(reading.beatErrorMs);
  }, [reading.beatErrorMs, onBeatErrorChange]);

  const readingRef = useRef(reading);
  readingRef.current = reading;

  // Real-time 60fps Witschi Chronoscope Dot-Trace + 3-Peak Acoustic Impulse Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let isVisible = true;
    const startMs = performance.now();

    const drawFrame = (nowMs: number) => {
      const r = readingRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const width = canvas.width / dpr;
      const height = canvas.height / dpr;
      if (width <= 0 || height <= 0) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const elapsedSec = (nowMs - startMs) / 1000;

      // 1. Deep Geneva Racing Emerald Witschi CRT Instrument Background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#071b13');
      bgGrad.addColorStop(0.68, '#05140e');
      bgGrad.addColorStop(1, '#040e0a');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      const padL = 44;
      const padR = 16;
      const padT = 16;
      const traceH = Math.floor(height * 0.67);
      const plotW = Math.max(120, width - padL - padR);
      const oscTop = padT + traceH + 14;
      const oscH = Math.max(46, height - oscTop - 14);

      // 2. COSC Tolerance Corridor Band (-4.0 / +6.0 s/d around center horizon)
      const rateToY = (rateSd: number) => {
        const clampedRate = Math.max(-15, Math.min(15, rateSd));
        const yNorm = 0.5 - clampedRate / 34;
        return padT + yNorm * traceH;
      };

      const yPlus6 = rateToY(6.0);
      const yMinus4 = rateToY(-4.0);
      const yZero = rateToY(0);

      ctx.fillStyle = r.coscPass
        ? 'rgba(16, 185, 129, 0.075)'
        : 'rgba(225, 29, 72, 0.065)';
      ctx.fillRect(padL, yPlus6, plotW, yMinus4 - yPlus6);

      // Horizontal calibration gridlines
      const gridRates = [10, 6, 0, -4, -10];
      ctx.font = '500 9.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      for (const gr of gridRates) {
        const gy = rateToY(gr);
        ctx.beginPath();
        ctx.moveTo(padL, gy);
        ctx.lineTo(padL + plotW, gy);
        if (gr === 0) {
          ctx.strokeStyle = 'rgba(216, 178, 99, 0.42)';
          ctx.setLineDash([]);
          ctx.lineWidth = 1;
        } else if (gr === 6 || gr === -4) {
          ctx.strokeStyle = r.coscPass
            ? 'rgba(52, 211, 153, 0.45)'
            : 'rgba(251, 113, 133, 0.48)';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1;
        } else {
          ctx.strokeStyle = 'rgba(181, 137, 49, 0.14)';
          ctx.setLineDash([2, 5]);
          ctx.lineWidth = 0.8;
        }
        ctx.stroke();

        ctx.fillStyle =
          gr === 0
            ? '#d8b263'
            : gr === 6 || gr === -4
              ? r.coscPass
                ? '#6ee7b7'
                : '#fda4af'
              : 'rgba(207, 198, 180, 0.55)';
        const label = gr > 0 ? `+${gr}` : `${gr}`;
        ctx.fillText(label, padL - 7, gy);
      }

      // Vertical time-sweep gridlines
      ctx.setLineDash([2, 6]);
      ctx.strokeStyle = 'rgba(181, 137, 49, 0.12)';
      ctx.lineWidth = 0.8;
      const vCols = 8;
      const scrollFrac = (elapsedSec * 0.25) % 1;
      for (let c = 0; c <= vCols; c += 1) {
        const x = padL + ((c - scrollFrac + vCols) % vCols) * (plotW / vCols);
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + traceH);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // 3. Live Witschi Upper (Tick) & Lower (Tock) Dot-Trace Stream
      const dotCount = width < 420 ? 54 : 84;
      const samples = generateTimegrapherTraceSamples(r, dotCount, elapsedSec);

      const tickColor = r.coscPass ? '#e8c97e' : '#fb7185';
      const tockColor = r.coscPass ? '#5eead4' : '#f59e0b';

      // Faint connecting trace guideline for ultra-crisp slope legibility
      ctx.beginPath();
      samples.forEach((s, idx) => {
        const sx = padL + s.xNorm * plotW;
        const sy = padT + s.tickYNorm * traceH;
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.strokeStyle = r.coscPass
        ? 'rgba(232, 201, 126, 0.22)'
        : 'rgba(251, 113, 133, 0.26)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.beginPath();
      samples.forEach((s, idx) => {
        const sx = padL + s.xNorm * plotW;
        const sy = padT + s.tockYNorm * traceH;
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.strokeStyle = r.coscPass
        ? 'rgba(94, 234, 212, 0.20)'
        : 'rgba(245, 158, 11, 0.24)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Render crisp Witschi acoustic impulse dots (fade older left edge, bright live right edge)
      const headIndex = samples.length - 1;
      for (const s of samples) {
        const sx = padL + s.xNorm * plotW;
        const yTick = padT + s.tickYNorm * traceH;
        const yTock = padT + s.tockYNorm * traceH;
        const ageAlpha = 0.28 + 0.72 * s.xNorm;
        const dotR = s.index === headIndex ? 2.7 : 1.75;

        ctx.globalAlpha = ageAlpha;
        ctx.fillStyle = tickColor;
        ctx.beginPath();
        ctx.arc(sx, yTick, dotR, 0, Math.PI * 2);
        ctx.fill();

        if (r.beatErrorMs > 0.01) {
          ctx.fillStyle = tockColor;
          ctx.beginPath();
          ctx.arc(sx, yTock, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // Live active laser read-head on right edge
      const lastSample = samples[headIndex];
      if (lastSample) {
        const hx = padL + lastSample.xNorm * plotW;
        const hy = padT + ((lastSample.tickYNorm + lastSample.tockYNorm) / 2) * traceH;
        ctx.strokeStyle = 'rgba(216, 178, 99, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hx, padT);
        ctx.lineTo(hx, padT + traceH);
        ctx.stroke();

        ctx.fillStyle = r.coscPass ? '#34d399' : '#fb7185';
        ctx.beginPath();
        ctx.arc(hx, hy, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Right-hand slope telemetry tag inside trace window
      ctx.textAlign = 'right';
      ctx.fillStyle = r.coscPass ? '#ebd39c' : '#fda4af';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      const rateSigned = `${r.effectiveRateSecPerDay >= 0 ? '+' : ''}${r.effectiveRateSecPerDay.toFixed(2)} s/d`;
      ctx.fillText(
        `RATE ${rateSigned}  |  AMP ${r.amplitudeDeg.toFixed(0)}°  |  BE ${r.beatErrorMs.toFixed(2)} ms`,
        padL + plotW - 6,
        padT + 10,
      );

      // Divider rule between Dot-Trace and Acoustic Impulse Oscilloscope
      ctx.strokeStyle = 'rgba(181, 137, 49, 0.38)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, oscTop - 6);
      ctx.lineTo(padL + plotW, oscTop - 6);
      ctx.stroke();

      // 4. Lower Strip: Live 3-Peak Swiss Lever Acoustic Impulse Oscilloscope
      const oscMidY = oscTop + oscH / 2;
      ctx.strokeStyle = 'rgba(181, 137, 49, 0.18)';
      ctx.beginPath();
      ctx.moveTo(padL, oscMidY);
      ctx.lineTo(padL + plotW, oscMidY);
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(207, 198, 180, 0.6)';
      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillText('MIC', padL - 7, oscMidY);

      const beatScroll = (elapsedSec * r.frequencyHz * 0.55) % 1;
      ctx.beginPath();
      const wavePts = 140;
      for (let i = 0; i <= wavePts; i += 1) {
        const u = i / wavePts;
        const phase = (u + beatScroll) % 1;
        const env = computeAcousticImpulseEnvelope(phase, r.amplitudeDeg);
        const wx = padL + u * plotW;
        const wy = oscMidY - env * (oscH * 0.44);
        if (i === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.strokeStyle = r.coscPass ? '#d8b263' : '#fb7185';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Frame border inside canvas
      ctx.strokeStyle = 'rgba(181, 137, 49, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(padL, padT, plotW, traceH);

      // Subtle zero label highlight
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(216, 178, 99, 0.55)';
      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillText('0.0 s/d REF', padL + 6, yZero - 6);
    };

    let scrollingUntilMs = 0;
    const onScrollYield = () => {
      scrollingUntilMs = performance.now() + 220;
    };
    window.addEventListener('wheel', onScrollYield, { passive: true });
    window.addEventListener('scroll', onScrollYield, { passive: true });

    const resizeCanvas = () => {
      const cssW = Math.max(240, Math.floor(canvas.clientWidth || container.clientWidth || 620));
      const cssH = Math.max(220, Math.floor(canvas.clientHeight || (cssW < 420 ? 270 : 320)));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const targetW = Math.floor(cssW * dpr);
      const targetH = Math.floor(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    resizeCanvas();

    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resizeCanvas) : null;
    ro?.observe(container);

    let isDisposed = false;
    let lastMs = performance.now();
    let scopeClockMs = performance.now();
    let reducedMotion = false;
    const unsubReduced = subscribeReducedMotion((reduced) => {
      reducedMotion = reduced;
    });

    const loop = (nowMs: number) => {
      rafId = 0;
      if (isDisposed || !shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) {
        return;
      }
      if (nowMs < scrollingUntilMs) {
        lastMs = nowMs;
        rafId = window.requestAnimationFrame(loop);
        return;
      }
      const dt = clampFrameDelta(nowMs, lastMs, 0.05);
      lastMs = nowMs;
      scopeClockMs += dt * 1000 * (reducedMotion ? 0.35 : 1.0);
      drawFrame(scopeClockMs);
      if (!isDisposed && shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const syncLoop = () => {
      if (isDisposed) return;
      if (shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) {
        if (rafId === 0) {
          lastMs = performance.now();
          rafId = window.requestAnimationFrame(loop);
        }
      } else if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
              syncLoop();
            },
            { threshold: 0.05 },
          )
        : null;
    io?.observe(container);

    const onVisibilityChange = () => {
      syncLoop();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    syncLoop();

    return () => {
      isDisposed = true;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('wheel', onScrollYield);
      window.removeEventListener('scroll', onScrollYield);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      ro?.disconnect();
      io?.disconnect();
      unsubReduced();
    };
  }, []);

  const handleResetRegulator = () => {
    setRegulatorOffset(0);
    setBeatErrorMs(0.1);
    setLiftAngleDeg(52);
    setPosition('DU');
  };

  return (
    <section
      id="timegrapher-bench"
      className="scroll-mt-28 border-t border-[var(--border)] bg-[var(--bg)] py-16 lg:py-22"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Centered Swiss Observatory Header */}
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <span className="h-px w-8 bg-[var(--gold)] sm:w-12" aria-hidden="true" />
            <p className="font-mono-tech text-[10px] font-semibold tracking-[0.26em] text-[var(--gold-text)] uppercase">
              {copy.tgBadge}
            </p>
            <span className="h-px w-8 bg-[var(--gold)] sm:w-12" aria-hidden="true" />
          </div>

          <h2 className="mt-3 font-serif-luxury text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-5xl">
            {copy.tgTitle}
          </h2>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
            {copy.tgSubtitle}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <div
              data-testid="timegrapher-cosc-badge"
              className={`inline-flex items-center gap-2 rounded-[2px] border px-4 py-2 font-mono-tech text-[11px] font-semibold tracking-[0.18em] uppercase transition ${
                reading.coscPass
                  ? 'border-[var(--pass-border)] bg-[var(--pass-bg)] text-[var(--pass-ink)]'
                  : 'border-[var(--ruby)]/70 bg-[var(--ruby-soft)] text-[var(--ruby)]'
              }`}
            >
              <ShieldCheckIcon className="h-4 w-4 shrink-0" />
              <span>{reading.coscPass ? copy.tgPassBadge : copy.tgFailBadge}</span>
            </div>

            <span
              data-testid="timegrapher-grade-pill"
              className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono-tech text-[10.5px] font-semibold tracking-[0.16em] text-[var(--gold-text)] uppercase"
            >
              {reading.gradeLabel}
            </span>
          </div>
        </div>

        {/* Main 12-Column Witschi Bench Grid */}
        <div className="mt-10 grid gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* LEFT 7 COLUMNS: LIVE WITSCHI ACOUSTIC DOT-TRACE CANVAS INSTRUMENT */}
          <div className="vitrine-pedestal relative flex min-w-0 flex-col justify-between rounded-[3px] border border-[#b58931]/65 p-3.5 sm:p-5 lg:col-span-7">
            {/* 18K Champagne Gold Corner Ticks */}
            <span aria-hidden="true" className="pointer-events-none absolute top-1.5 left-1.5 h-3.5 w-3.5 border-t-2 border-l-2 border-[#d8b263]" />
            <span aria-hidden="true" className="pointer-events-none absolute top-1.5 right-1.5 h-3.5 w-3.5 border-t-2 border-r-2 border-[#d8b263]" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-1.5 left-1.5 h-3.5 w-3.5 border-b-2 border-l-2 border-[#d8b263]" />
            <span aria-hidden="true" className="pointer-events-none absolute right-1.5 bottom-1.5 h-3.5 w-3.5 border-r-2 border-b-2 border-[#d8b263]" />

            {/* Instrument Top Telemetry Plaque */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#b58931]/35 pb-2.5 font-mono-tech text-[10px]">
              <div className="flex items-center gap-2 text-[#f7f3eb]">
                <span className="beat-dot h-2 w-2 rounded-full bg-[#34d399]" />
                <span className="font-semibold tracking-[0.18em]">
                  WITSCHI CHRONOSCOPE X1 &bull; {reading.calibreCode}
                </span>
              </div>
              <span className="tracking-wider text-[#d8b263]">
                {reading.frequencyVph.toLocaleString('en-US')} VPH &bull; {reading.beatPeriodMs.toFixed(1)} ms/beat
              </span>
            </div>

            {/* Live HTML5 Canvas Viewport */}
            <div
              ref={containerRef}
              className="w-full min-w-0 overflow-hidden rounded-[2px] border border-[#b58931]/40 bg-[#05140e]"
            >
              <canvas
                ref={canvasRef}
                data-testid="timegrapher-canvas"
                aria-label="Live Swiss Witschi Acoustic Timegrapher Dot-Trace Canvas"
                className="block h-[270px] w-full sm:h-[320px]"
              />
            </div>

            {/* Bottom Legend & Acoustic Waveform Note */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1 font-mono-tech text-[10px] text-[#cfc6b4]">
              <div className="flex flex-wrap items-center gap-3.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#e8c97e]" />
                  <span>{copy.tgTraceLegendTick}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#5eead4]" />
                  <span>{copy.tgTraceLegendTock}</span>
                </span>
              </div>
              <span className="text-[#b58931]">{copy.tgOscilloscopeLabel}</span>
            </div>
          </div>

          {/* RIGHT 5 COLUMNS: WATCHMAKER REGULATOR CALIBRATION CONSOLE */}
          <div className="maison-folio flex min-w-0 flex-col justify-between rounded-[3px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-5 sm:p-6 lg:col-span-5">
            <div>
              {/* 4 Live Numeric Telemetry Tiles */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-[2px] border border-[var(--border)] bg-[var(--bg)] p-3">
                  <span className="block font-mono-tech text-[9.5px] tracking-[0.14em] uppercase text-[var(--muted)]">
                    {copy.tgRateReadout}
                  </span>
                  <span
                    data-testid="tg-rate-value"
                    className={`mt-1 block font-mono-tech text-xl font-bold ${
                      reading.coscRatePass ? 'text-[var(--ink)]' : 'text-[var(--ruby)]'
                    }`}
                  >
                    {reading.effectiveRateSecPerDay >= 0 ? '+' : ''}
                    {reading.effectiveRateSecPerDay.toFixed(2)}
                    <span className="ml-1 text-[11px] font-normal text-[var(--muted)]">s/d</span>
                  </span>
                </div>

                <div className="rounded-[2px] border border-[var(--border)] bg-[var(--bg)] p-3">
                  <span className="block font-mono-tech text-[9.5px] tracking-[0.14em] uppercase text-[var(--muted)]">
                    {copy.tgAmpReadout}
                  </span>
                  <span
                    data-testid="tg-amp-value"
                    className={`mt-1 block font-mono-tech text-xl font-bold ${
                      reading.coscAmplitudePass ? 'text-[var(--gold-text)]' : 'text-[var(--ruby)]'
                    }`}
                  >
                    {reading.amplitudeDeg.toFixed(0)}°
                    <span className="ml-1 text-[11px] font-normal text-[var(--muted)]">240–315°</span>
                  </span>
                </div>

                <div className="rounded-[2px] border border-[var(--border)] bg-[var(--bg)] p-3">
                  <span className="block font-mono-tech text-[9.5px] tracking-[0.14em] uppercase text-[var(--muted)]">
                    {copy.tgBeatErrReadout}
                  </span>
                  <span
                    data-testid="tg-beat-value"
                    className={`mt-1 block font-mono-tech text-lg font-bold ${
                      reading.coscBeatErrorPass ? 'text-[var(--ink)]' : 'text-[var(--ruby)]'
                    }`}
                  >
                    {reading.beatErrorMs.toFixed(2)}
                    <span className="ml-1 text-[11px] font-normal text-[var(--muted)]">ms</span>
                  </span>
                </div>

                <div className="rounded-[2px] border border-[var(--border)] bg-[var(--bg)] p-3">
                  <span className="block font-mono-tech text-[9.5px] tracking-[0.14em] uppercase text-[var(--muted)]">
                    {copy.tgLiftReadout}
                  </span>
                  <span
                    data-testid="tg-lift-value"
                    className="mt-1 block font-mono-tech text-lg font-bold text-[var(--ink)]"
                  >
                    {reading.liftAngleDeg.toFixed(0)}°
                    <span className="ml-1 text-[11px] font-normal text-[var(--muted)]">
                      / {reading.frequencyHz.toFixed(0)}Hz
                    </span>
                  </span>
                </div>
              </div>

              {/* Control 1: Hairspring Regulator Index (-15 to +15 s/d) */}
              <div className="mt-5 border-t border-[var(--border)] pt-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="regulator-slider"
                    className="font-mono-tech text-[10px] font-semibold tracking-[0.15em] uppercase text-[var(--ink-secondary)]"
                  >
                    {copy.tgRegulatorLabel}
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tech text-xs font-bold text-[var(--gold-text)]">
                      {regulatorOffset >= 0 ? '+' : ''}
                      {regulatorOffset.toFixed(1)} s/d
                    </span>
                    <button
                      type="button"
                      data-testid="regulator-reset-btn"
                      onClick={handleResetRegulator}
                      className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg)] px-2 py-0.5 font-mono-tech text-[9.5px] font-semibold text-[var(--ink-secondary)] transition hover:border-[var(--gold)] hover:text-[var(--ink)]"
                    >
                      <ResetIcon className="h-2.5 w-2.5" />
                      <span>{copy.tgResetRegulator}</span>
                    </button>
                  </div>
                </div>
                <input
                  id="regulator-slider"
                  data-testid="regulator-slider"
                  type="range"
                  min={TIMEGRAPHER_BOUNDS.regulatorMin}
                  max={TIMEGRAPHER_BOUNDS.regulatorMax}
                  step={0.5}
                  value={regulatorOffset}
                  onChange={(e) => setRegulatorOffset(Number(e.target.value))}
                  className="horology-slider mt-2"
                />
                <div className="mt-1 flex justify-between font-mono-tech text-[9.5px] text-[var(--muted)]">
                  <span>-15.0 s/d (Retard)</span>
                  <span>0.0 s/d</span>
                  <span>+15.0 s/d (Avance)</span>
                </div>
              </div>

              {/* Control 2: Beat Error (0.0 to 0.8 ms) */}
              <div className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="beat-error-slider"
                    className="font-mono-tech text-[10px] font-semibold tracking-[0.15em] uppercase text-[var(--ink-secondary)]"
                  >
                    {copy.tgBeatErrorLabel}
                  </label>
                  <span className="font-mono-tech text-xs font-bold text-[var(--ink)]">
                    {beatErrorMs.toFixed(2)} ms
                  </span>
                </div>
                <input
                  id="beat-error-slider"
                  data-testid="beat-error-slider"
                  type="range"
                  min={TIMEGRAPHER_BOUNDS.beatErrorMin}
                  max={TIMEGRAPHER_BOUNDS.beatErrorMax}
                  step={0.05}
                  value={beatErrorMs}
                  onChange={(e) => setBeatErrorMs(Number(e.target.value))}
                  className="horology-slider mt-2"
                />
                <div className="mt-1 flex justify-between font-mono-tech text-[9.5px] text-[var(--muted)]">
                  <span>0.0 ms (In Beat)</span>
                  <span>0.6 ms (COSC Max)</span>
                  <span>0.8 ms</span>
                </div>
              </div>

              {/* Control 3: Lift Angle (48° to 55°) */}
              <div className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="lift-angle-slider"
                    className="font-mono-tech text-[10px] font-semibold tracking-[0.15em] uppercase text-[var(--ink-secondary)]"
                  >
                    {copy.tgLiftAngleLabel}
                  </label>
                  <span className="font-mono-tech text-xs font-bold text-[var(--ink)]">
                    {liftAngleDeg}°
                  </span>
                </div>
                <input
                  id="lift-angle-slider"
                  data-testid="lift-angle-slider"
                  type="range"
                  min={TIMEGRAPHER_BOUNDS.liftAngleMin}
                  max={TIMEGRAPHER_BOUNDS.liftAngleMax}
                  step={1}
                  value={liftAngleDeg}
                  onChange={(e) => setLiftAngleDeg(Number(e.target.value))}
                  className="horology-slider mt-2"
                />
                <div className="mt-1 flex justify-between font-mono-tech text-[9.5px] text-[var(--muted)]">
                  <span>48°</span>
                  <span>52° (Swiss Lever Std)</span>
                  <span>55°</span>
                </div>
              </div>
            </div>

            {/* Control 4: Testing Orientation Pills + ISO 3159 Verification Strip */}
            <div className="mt-5 border-t border-[var(--border)] pt-4">
              <p className="font-mono-tech text-[10px] font-semibold tracking-[0.15em] uppercase text-[var(--muted)]">
                {copy.tgPositionLabel}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {TIMEGRAPHER_POSITIONS.map((p) => {
                  const active = position === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`pos-${p.id}`}
                      onClick={() => setPosition(p.id)}
                      className={`rounded-[2px] border px-2 py-2 font-mono-tech text-[10.5px] font-semibold transition ${
                        active
                          ? 'border-[#b58931] bg-[#0d2b20] text-[#f7f3eb]'
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)]'
                      }`}
                    >
                      {language === 'vi' ? p.labelVi : p.labelEn}
                    </button>
                  );
                })}
              </div>

              {/* 3 Compact ISO 3159 Pass/Fail Check Chips */}
              <div className="mt-3 grid grid-cols-3 gap-1.5 font-mono-tech text-[9.5px]">
                <div
                  className={`rounded-[2px] border px-2 py-1.5 text-center font-semibold ${
                    reading.coscRatePass
                      ? 'border-[var(--pass-border)] bg-[var(--gold-soft)] text-[var(--pass-inline)]'
                      : 'border-[var(--ruby)]/55 bg-[var(--ruby-soft)] text-[var(--ruby)]'
                  }`}
                >
                  RATE {reading.coscRatePass ? 'PASS' : 'FAIL'}
                </div>
                <div
                  className={`rounded-[2px] border px-2 py-1.5 text-center font-semibold ${
                    reading.coscAmplitudePass
                      ? 'border-[var(--pass-border)] bg-[var(--gold-soft)] text-[var(--pass-inline)]'
                      : 'border-[var(--ruby)]/55 bg-[var(--ruby-soft)] text-[var(--ruby)]'
                  }`}
                >
                  AMP {reading.coscAmplitudePass ? 'PASS' : 'FAIL'}
                </div>
                <div
                  className={`rounded-[2px] border px-2 py-1.5 text-center font-semibold ${
                    reading.coscBeatErrorPass
                      ? 'border-[var(--pass-border)] bg-[var(--gold-soft)] text-[var(--pass-inline)]'
                      : 'border-[var(--ruby)]/55 bg-[var(--ruby-soft)] text-[var(--ruby)]'
                  }`}
                >
                  BEAT {reading.coscBeatErrorPass ? 'PASS' : 'FAIL'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default WatchmakerTimegrapher;
