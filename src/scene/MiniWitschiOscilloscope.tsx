import { useEffect, useRef } from 'react';
import { MagnetIcon } from '../components/Icons';
import {
  BENCH_PHYSICS,
  generateBenchWitschiTrace,
  type BenchHairspringMaterial,
  type BenchTimegrapherTelemetry,
} from '../engines/watchmakerBenchEngine';
import {
  clampFrameDelta,
  shouldRunRafLoop,
  subscribeReducedMotion,
} from '../utils/studioMotion';

interface MiniWitschiOscilloscopeProps {
  telemetry: BenchTimegrapherTelemetry;
  magnetDistanceCm: number;
  hairspringMaterial: BenchHairspringMaterial;
  onChangeDistanceCm: (distanceCm: number) => void;
  onChangeHairspringMaterial: (material: BenchHairspringMaterial) => void;
  language: 'en' | 'vi';
  compact?: boolean;
}

export function MiniWitschiOscilloscope({
  telemetry,
  magnetDistanceCm,
  hairspringMaterial,
  onChangeDistanceCm,
  onChangeHairspringMaterial,
  language,
  compact = false,
}: MiniWitschiOscilloscopeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const telemetryRef = useRef(telemetry);
  telemetryRef.current = telemetry;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let rafId = 0;
    let isVisible = true;
    let isDisposed = false;
    let reducedMotion = false;
    let lastMs = performance.now();
    let scopeTimeSec = 0;

    const unsubReduced = subscribeReducedMotion((reduced) => {
      reducedMotion = reduced;
    });

    const renderScope = (now: number) => {
      rafId = 0;
      if (isDisposed || !shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) {
        return;
      }
      const dt = clampFrameDelta(now, lastMs, 0.05);
      lastMs = now;
      scopeTimeSec += dt * (reducedMotion ? 0.35 : 1.0);
      const cssW = canvas.clientWidth || 236;
      const cssH = canvas.clientHeight || 68;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(cssW * dpr);
      const h = Math.round(cssH * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const t = telemetryRef.current;

      // Dark Witschi observatory CRT screen backdrop
      ctx.fillStyle = '#04100b';
      ctx.fillRect(0, 0, w, h);

      // Subtle COSC tolerance corridor band near vertical center
      ctx.fillStyle =
        t.traceMode === 'CRIMSON_MAGNETIZED'
          ? 'rgba(225, 29, 72, 0.08)'
          : 'rgba(16, 185, 129, 0.09)';
      ctx.fillRect(0, h * 0.34, w, h * 0.32);

      // Precision horological graticule grid
      ctx.strokeStyle = 'rgba(181, 137, 49, 0.14)';
      ctx.lineWidth = Math.max(1, dpr * 0.7);
      for (let gx = 1; gx < 6; gx += 1) {
        const x = (w / 6) * gx;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }

      // 0.0 s/d centerline dashed rule
      ctx.save();
      ctx.setLineDash([3 * dpr, 3 * dpr]);
      ctx.strokeStyle = 'rgba(216, 178, 99, 0.38)';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.lineTo(w, h * 0.5);
      ctx.stroke();
      ctx.restore();

      // Generate live dual tick/tock scatter dots
      const samples = generateBenchWitschiTrace(t, 52, scopeTimeSec);
      const isAlarm = t.traceMode === 'CRIMSON_MAGNETIZED';
      const isAmber = t.traceMode === 'AMBER_LOW_RESERVE';
      const primaryColor = isAlarm ? '#f43f5e' : isAmber ? '#f59e0b' : '#34d399';
      const secondaryColor = isAlarm ? '#fda4af' : isAmber ? '#fcd34d' : '#a7f3d0';

      // Soft connecting trace ribbon (only tight when not shattered)
      if (!isAlarm) {
        ctx.strokeStyle = isAmber
          ? 'rgba(245, 158, 11, 0.38)'
          : 'rgba(52, 211, 153, 0.42)';
        ctx.lineWidth = Math.max(1, dpr * 1.1);
        ctx.beginPath();
        samples.forEach((s, idx) => {
          const x = 6 * dpr + s.xNorm * (w - 12 * dpr);
          const y = s.tickYNorm * h;
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }

      // Draw crisp Witschi dot-trace impulses (Tick, Tock, and erratic double-beat ghost echoes!)
      const dotR = Math.max(1.3, 1.55 * dpr);
      for (let i = 0; i < samples.length; i += 1) {
        const s = samples[i];
        const x = 6 * dpr + s.xNorm * (w - 12 * dpr);
        const yTick = s.tickYNorm * h;
        const yTock = s.tockYNorm * h;

        // Upper Tick dot
        ctx.fillStyle = primaryColor;
        ctx.beginPath();
        ctx.arc(x, yTick, dotR, 0, Math.PI * 2);
        ctx.fill();

        // Lower Tock dot
        ctx.fillStyle = secondaryColor;
        ctx.beginPath();
        ctx.arc(x, yTock, dotR * 0.9, 0, Math.PI * 2);
        ctx.fill();

        // Magnetized erratic double-beat ghost dot scatter
        if (s.doubleBeatEchoYNorm !== null) {
          ctx.fillStyle = 'rgba(251, 113, 133, 0.78)';
          ctx.beginPath();
          ctx.arc(x + 1.5 * dpr, s.doubleBeatEchoYNorm * h, dotR * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!isDisposed && shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) {
        rafId = window.requestAnimationFrame(renderScope);
      }
    };

    const syncLoop = () => {
      if (isDisposed) return;
      if (shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) {
        if (rafId === 0) {
          lastMs = performance.now();
          rafId = window.requestAnimationFrame(renderScope);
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
    io?.observe(canvas);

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
      document.removeEventListener('visibilitychange', onVisibilityChange);
      io?.disconnect();
      unsubReduced();
    };
  }, []);

  const isMagnetized = telemetry.isMagnetized;
  // Invert slider value so dragging RIGHT pulls magnet CLOSER (15.0 cm -> 0.5 cm) and ramps Gauss UP!
  const proximityVal = Number(
    (
      BENCH_PHYSICS.magnetDistanceMaxCm +
      BENCH_PHYSICS.magnetDistanceMinCm -
      magnetDistanceCm
    ).toFixed(2),
  );

  const handleProximitySlider = (rawProximity: number) => {
    const nextDist = Number(
      (
        BENCH_PHYSICS.magnetDistanceMaxCm +
        BENCH_PHYSICS.magnetDistanceMinCm -
        rawProximity
      ).toFixed(2),
    );
    onChangeDistanceCm(nextDist);
  };

  return (
    <div
      data-testid="magnet-witschi-hud"
      className={`pointer-events-auto rounded-[2px] border backdrop-blur-md transition ${
        isMagnetized
          ? 'border-[#f43f5e]/85 bg-[#19060d]/92 shadow-[0_12px_32px_rgba(225,29,72,0.32)]'
          : 'border-[#b58931]/65 bg-[#061811]/92 shadow-[0_12px_32px_rgba(0,0,0,0.48)]'
      } ${compact ? 'w-full p-2.5' : 'w-[244px] p-2.5'}`}
    >
      {/* Header Status Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <MagnetIcon
            className={`h-3.5 w-3.5 shrink-0 ${
              isMagnetized ? 'text-[#fb7185]' : 'text-[#22d3ee]'
            }`}
          />
          <span className="font-mono-tech text-[9.5px] font-bold tracking-[0.14em] uppercase text-[#f7f3eb]">
            WITSCHI 15,000G
          </span>
        </div>
        <span
          data-testid="magnet-status-badge"
          className={`rounded-[2px] px-1.5 py-0.5 font-mono-tech text-[8.5px] font-bold tracking-wider uppercase ${
            isMagnetized
              ? 'border border-[#fb7185]/70 bg-[#e11d48]/30 text-[#fda4af]'
              : 'border border-[#34d399]/60 bg-[#065f46]/55 text-[#6ee7b7]'
          }`}
        >
          {telemetry.statusBadge}
        </span>
      </div>

      {/* Live 60FPS Witschi Mini-Oscilloscope Canvas */}
      <div className="mt-1.5 overflow-hidden rounded-[2px] border border-[#b58931]/35 bg-[#04100b]">
        <canvas
          ref={canvasRef}
          data-testid="witschi-mini-canvas"
          className="block h-[66px] w-full"
        />
      </div>

      {/* Live Telemetry Strip: Flux / Rate / Beat Error / Amplitude */}
      <div className="mt-1.5 grid grid-cols-4 gap-1 text-center font-mono-tech">
        <div className="rounded-[2px] border border-[#b58931]/25 bg-[#04120c]/90 px-1 py-1">
          <span className="block text-[7.5px] tracking-wider uppercase text-[#9eb0a6]">
            FLUX
          </span>
          <span
            data-testid="magnet-flux-readout"
            className={`block text-[10px] font-bold ${
              telemetry.fluxGauss > 800 ? 'text-[#38bdf8]' : 'text-[#e8c97e]'
            }`}
          >
            {telemetry.fluxGauss.toLocaleString('en-US')}G
          </span>
        </div>
        <div className="rounded-[2px] border border-[#b58931]/25 bg-[#04120c]/90 px-1 py-1">
          <span className="block text-[7.5px] tracking-wider uppercase text-[#9eb0a6]">
            RATE
          </span>
          <span
            data-testid="magnet-rate-readout"
            className={`block text-[10px] font-bold ${
              isMagnetized ? 'text-[#fb7185]' : 'text-[#34d399]'
            }`}
          >
            {telemetry.rateSecPerDay >= 0 ? '+' : ''}
            {telemetry.rateSecPerDay.toFixed(1)}s
          </span>
        </div>
        <div className="rounded-[2px] border border-[#b58931]/25 bg-[#04120c]/90 px-1 py-1">
          <span className="block text-[7.5px] tracking-wider uppercase text-[#9eb0a6]">
            BEAT
          </span>
          <span
            data-testid="magnet-beat-readout"
            className={`block text-[10px] font-bold ${
              isMagnetized ? 'text-[#fb7185]' : 'text-[#6ee7b7]'
            }`}
          >
            {telemetry.beatErrorMs.toFixed(2)}ms
          </span>
        </div>
        <div className="rounded-[2px] border border-[#b58931]/25 bg-[#04120c]/90 px-1 py-1">
          <span className="block text-[7.5px] tracking-wider uppercase text-[#9eb0a6]">
            AMP
          </span>
          <span className="block text-[10px] font-bold text-[#f7f3eb]">
            {telemetry.amplitudeDeg.toFixed(0)}&deg;
          </span>
        </div>
      </div>

      {/* Hairspring Alloy Toggle: Nivarox Steel vs Silicon Spiromax (Si) */}
      <div className="mt-2 grid grid-cols-2 gap-1">
        <button
          type="button"
          data-testid="alloy-nivarox-btn"
          onClick={() => onChangeHairspringMaterial('nivarox-steel')}
          className={`rounded-[2px] border px-2 py-1 font-mono-tech text-[9.5px] font-semibold tracking-wide transition ${
            hairspringMaterial === 'nivarox-steel'
              ? isMagnetized
                ? 'border-[#fb7185] bg-[#9f1239]/75 text-white'
                : 'border-[#d8b263] bg-[#b58931] text-[#061811]'
              : 'border-[#b58931]/35 bg-[#0a2319] text-[#cfc7b8] hover:border-[#d8b263]'
          }`}
        >
          Nivarox Steel
        </button>
        <button
          type="button"
          data-testid="alloy-silicon-btn"
          onClick={() => onChangeHairspringMaterial('silicon-spiromax')}
          className={`rounded-[2px] border px-2 py-1 font-mono-tech text-[9.5px] font-semibold tracking-wide transition ${
            hairspringMaterial === 'silicon-spiromax'
              ? 'border-[#34d399] bg-[#065f46] text-[#ecfdf5]'
              : 'border-[#b58931]/35 bg-[#0a2319] text-[#cfc7b8] hover:border-[#34d399]'
          }`}
        >
          Silicon Si-14
        </button>
      </div>

      {/* Magnet Distance Scrubber (15.0 cm -> 0.5 cm) */}
      <div className="mt-2">
        <div className="flex items-center justify-between font-mono-tech text-[9px] text-[#c7bda9]">
          <span className="tracking-wider uppercase">
            {language === 'vi' ? 'Khoảng Cách Nam Châm' : 'Magnet Distance'}
          </span>
          <span
            data-testid="magnet-distance-readout"
            className="font-bold text-[#38bdf8]"
          >
            {magnetDistanceCm.toFixed(1)} cm
          </span>
        </div>
        <input
          type="range"
          data-testid="magnet-distance-slider"
          aria-label="Magnet Distance from Balance Wheel"
          min={BENCH_PHYSICS.magnetDistanceMinCm}
          max={BENCH_PHYSICS.magnetDistanceMaxCm}
          step={0.1}
          value={proximityVal}
          onChange={(e) => handleProximitySlider(Number(e.target.value))}
          className="horology-slider-vitrine mt-1"
        />
        <div className="mt-0.5 flex justify-between font-mono-tech text-[8px] text-[#9eb0a6]">
          <span>15.0 cm (23 G)</span>
          <span>0.5 cm (15,000 G)</span>
        </div>
      </div>
    </div>
  );
}

export default MiniWitschiOscilloscope;
