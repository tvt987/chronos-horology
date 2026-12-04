import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CrownWindIcon,
  FlagIcon,
  FlybackIcon,
  LayersIcon,
  LoupeIcon,
  MagnetIcon,
  MoonIcon,
  PauseIcon,
  PlayIcon,
} from '../components/Icons';
import { getCalibreById } from '../data/horologyCatalog';
import type { I18nCopy } from '../data/i18n';
import { formatChronoTime } from '../engines/horologyEngine';
import {
  computeBenchMainspringState,
  computeBenchTimegrapherTelemetry,
  type BenchHairspringMaterial,
  type FlybackChronoStatus,
} from '../engines/watchmakerBenchEngine';
import type {
  CameraPresetId,
  Language,
  ThemeMode,
  TimeWarpSpeed,
  WatchConfiguration,
} from '../types/horology';
import { MiniWitschiOscilloscope } from './MiniWitschiOscilloscope';
import {
  TourbillonStage3D,
  type ProjectedAnchor2D,
  type StageHoverInfo,
} from './TourbillonStage3D';
import { WatchmakerLoupeOverlay } from './WatchmakerLoupeOverlay';
import { formatFpsTelemetry, type FpsTelemetrySample } from '../utils/studioMotion';

const WARP_SPEEDS: TimeWarpSpeed[] = [1, 60, 3600];

interface WatchmakerStageWorkbenchProps {
  config: WatchConfiguration;
  cameraPreset: CameraPresetId;
  explodeProgress: number;
  selectedAnatomyLayer: number;
  lumeNight: boolean;
  timeWarp: TimeWarpSpeed;
  powerReserveHours: number;
  chronoElapsedMs: number;
  chronoStatus: FlybackChronoStatus;
  windPulseCount: number;
  pusherTopPulseCount: number;
  pusherBottomPulseCount: number;
  theme: ThemeMode;
  language: Language;
  copy: I18nCopy;
  movementPaused?: boolean;
  resetSignal?: number;
  onChangeTimeWarp: (speed: TimeWarpSpeed) => void;
  onToggleLume: () => void;
  onExplodeChange: (val: number) => void;
  onCrownWindTurns: (turns: number) => void;
  onChronoStartStop: () => void;
  onChronoFlybackReset: () => void;
  onChronoSplitLap: () => void;
}

export function WatchmakerStageWorkbench({
  config,
  cameraPreset,
  explodeProgress,
  selectedAnatomyLayer,
  lumeNight,
  timeWarp,
  powerReserveHours,
  chronoElapsedMs,
  chronoStatus,
  windPulseCount,
  pusherTopPulseCount,
  pusherBottomPulseCount,
  theme,
  language,
  copy,
  movementPaused = false,
  resetSignal = 0,
  onChangeTimeWarp,
  onToggleLume,
  onExplodeChange,
  onCrownWindTurns,
  onChronoStartStop,
  onChronoFlybackReset,
  onChronoSplitLap,
}: WatchmakerStageWorkbenchProps) {
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const [webglCanvas, setWebglCanvas] = useState<HTMLCanvasElement | null>(null);
  const tourbAnchorRef = useRef<ProjectedAnchor2D | null>(null);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 640px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Interactive Master Watchmaker Bench Tool States
  const [loupeActive, setLoupeActive] = useState(false);
  const [magnetLabActive, setMagnetLabActive] = useState(false);
  const [magnetDistanceCm, setMagnetDistanceCm] = useState(1.2);
  const [hairspringMaterial, setHairspringMaterial] =
    useState<BenchHairspringMaterial>('nivarox-steel');
  const [gravityTiltDeg, setGravityTiltDeg] = useState(0);
  const [hoverInfo, setHoverInfo] = useState<StageHoverInfo | null>(null);
  const [fpsTelemetry, setFpsTelemetry] = useState<FpsTelemetrySample>({
    fps: 60,
    frameMs: 16.7,
    paused: false,
  });

  const activeCalibre = getCalibreById(config.calibreId);

  const mainspringState = useMemo(
    () =>
      computeBenchMainspringState(
        powerReserveHours,
        activeCalibre.powerReserveHours,
      ),
    [powerReserveHours, activeCalibre.powerReserveHours],
  );

  const benchTelemetry = useMemo(
    () =>
      computeBenchTimegrapherTelemetry({
        powerReserveHours,
        maxReserveHours: activeCalibre.powerReserveHours,
        gravityTiltDeg,
        magnetActive: magnetLabActive,
        magnetDistanceCm,
        hairspringMaterial,
        frequencyHz: activeCalibre.frequencyHz,
        baseRateSecPerDay: activeCalibre.baseRateSecPerDay,
      }),
    [
      powerReserveHours,
      activeCalibre.powerReserveHours,
      activeCalibre.frequencyHz,
      activeCalibre.baseRateSecPerDay,
      gravityTiltDeg,
      magnetLabActive,
      magnetDistanceCm,
      hairspringMaterial,
    ],
  );

  const handleTourbillonAnchor = useCallback((anchor: ProjectedAnchor2D) => {
    tourbAnchorRef.current = anchor;
  }, []);

  const handleToggleLoupe = () => {
    setLoupeActive((prev) => !prev);
  };

  const handleToggleMagnetLab = () => {
    setMagnetLabActive((prev) => !prev);
  };

  const chronoRunning = chronoStatus === 'RUNNING';
  const reserveBarPct = Math.min(100, Math.max(0, mainspringState.reservePct));

  const hoverLabel = (() => {
    if (!hoverInfo) return null;
    if (hoverInfo.target === 'crown') {
      return language === 'vi'
        ? '3H NÚM VẶN • Nhấn / Kéo Lên Cót (+3.5h)'
        : '3H CROWN • Click / Drag to Wind (+3.5h)';
    }
    if (hoverInfo.target === 'pusher-top') {
      return language === 'vi'
        ? '2H NÚT BẤM • Chạy / Dừng Bấm Giờ'
        : '2H PUSHER • Start / Stop Chronograph';
    }
    if (hoverInfo.target === 'pusher-bottom') {
      return language === 'vi'
        ? '4H NÚT BẤM • Flyback Đặt Lại Tức Thì'
        : '4H PUSHER • Instant Flyback Reset';
    }
    return language === 'vi'
      ? 'NAM CHÂM NdFeB • Kéo Trái / Phải Đổi Từ Trường'
      : 'NdFeB MAGNET • Drag Left / Right to Adjust Gauss';
  })();

  const chronoTenthText = (() => {
    const safe = Math.max(0, Math.floor(chronoElapsedMs));
    const mins = Math.floor(safe / 60000);
    const secs = Math.floor((safe % 60000) / 1000);
    const tenths = Math.floor((safe % 1000) / 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  })();

  // Shared Flyback Chronograph & 7-Layer Exploded controls (overlaid on sm:, docked beneath on mobile)
  const renderChronoPlaque = (isMobileDock: boolean) => (
    <div
      className={`flex flex-wrap items-center gap-1.5 rounded-[2px] border border-[#b58931]/45 bg-[#061811]/88 backdrop-blur-md ${
        isMobileDock ? 'w-full justify-between px-2.5 py-2' : 'px-3 py-2'
      }`}
    >
      <div className="mr-1">
        <div className="flex items-center gap-1.5">
          <span className="font-mono-tech text-[8.5px] tracking-[0.16em] uppercase text-[#c7bda9]">
            {language === 'vi' ? 'Bấm Giờ Flyback' : 'Flyback Chrono'}
          </span>
          <span
            data-testid="chrono-status-badge"
            className={`rounded-[1px] px-1 py-px font-mono-tech text-[8px] font-bold tracking-wider uppercase ${
              chronoRunning
                ? 'bg-[#e11d48]/30 text-[#fda4af]'
                : chronoStatus === 'STOPPED'
                  ? 'bg-[#b58931]/30 text-[#ebd39c]'
                  : 'bg-[#143d2e] text-[#9eb0a6]'
            }`}
          >
            {chronoStatus}
          </span>
        </div>
        <span
          data-testid="chrono-readout"
          title={formatChronoTime(chronoElapsedMs)}
          className="block font-mono-tech text-sm font-bold leading-tight text-[#f7f3eb]"
        >
          {chronoTenthText}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-testid="chrono-start-btn"
          onClick={onChronoStartStop}
          className={`inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1.5 font-mono-tech text-[10px] font-bold tracking-wider uppercase transition ${
            chronoRunning
              ? 'bg-[#e11d48] text-white'
              : 'bg-[#b58931] text-[#071912] hover:bg-[#d8b263]'
          }`}
        >
          {chronoRunning ? <PauseIcon className="h-3 w-3" /> : <PlayIcon className="h-3 w-3" />}
          <span>{chronoRunning ? copy.chronoPause : '2H Start'}</span>
        </button>

        <button
          type="button"
          data-testid="chrono-reset-btn"
          onClick={onChronoFlybackReset}
          title="4H Flyback Reset Pusher"
          className="inline-flex items-center gap-1 rounded-[2px] border border-[#b58931]/55 bg-[#0d2b20] px-2 py-1.5 font-mono-tech text-[10px] font-semibold tracking-wider text-[#f7f3eb] transition hover:border-[#d8b263]"
        >
          <FlybackIcon className="h-3 w-3 text-[#d8b263]" />
          <span>4H Flyback</span>
        </button>

        <button
          type="button"
          data-testid="chrono-lap-btn"
          onClick={onChronoSplitLap}
          title={copy.chronoLap}
          className="inline-flex items-center gap-1 rounded-[2px] border border-[#b58931]/40 bg-[#082017] px-2 py-1.5 font-mono-tech text-[10px] font-semibold tracking-wider text-[#dcd4c4] transition hover:border-[#d8b263] hover:text-white"
        >
          <FlagIcon className="h-3 w-3 text-[#d8b263]" />
          <span className="hidden md:inline">{copy.chronoLap}</span>
        </button>
      </div>
    </div>
  );

  const renderExplodedPlaque = (isMobileDock: boolean) => (
    <div
      className={`flex items-center gap-2.5 rounded-[2px] border border-[#b58931]/45 bg-[#061811]/88 backdrop-blur-md ${
        isMobileDock ? 'w-full px-3 py-2' : 'min-w-[228px] px-3.5 py-2'
      }`}
    >
      <LayersIcon className="h-4 w-4 shrink-0 text-[#d8b263]" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between font-mono-tech text-[10px]">
          <span className="tracking-wider uppercase text-[#c7bda9]">
            {copy.explodedLabel}
          </span>
          <span
            data-testid="explode-pct"
            className="font-bold text-[#e8c97e]"
          >
            {Math.round(explodeProgress * 100)}%
          </span>
        </div>
        <input
          type="range"
          data-testid="explode-slider"
          aria-label={copy.explodedLabel}
          min={0}
          max={1}
          step={0.01}
          value={explodeProgress}
          onChange={(e) => onExplodeChange(Number(e.target.value))}
          className="horology-slider-vitrine mt-1"
        />
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-2">
      {/* Velvet-Emerald Interior Vitrine 3D WebGL Stage */}
      <div
        ref={stageBoxRef}
        className={`relative h-[410px] w-full overflow-hidden rounded-[2px] border border-[#b58931]/35 sm:h-[550px] lg:h-[608px] ${
          lumeNight ? 'vitrine-stage-lume' : 'vitrine-stage'
        }`}
      >
        <TourbillonStage3D
          config={config}
          cameraPreset={cameraPreset}
          explodeProgress={explodeProgress}
          lumeNight={lumeNight}
          timeWarp={timeWarp}
          powerReserveHours={powerReserveHours}
          chronoElapsedMs={chronoElapsedMs}
          windPulseCount={windPulseCount}
          pusherTopPulseCount={pusherTopPulseCount}
          pusherBottomPulseCount={pusherBottomPulseCount}
          theme={theme}
          focusedLayer={explodeProgress > 0.05 ? selectedAnatomyLayer : null}
          magnetLabActive={magnetLabActive}
          magnetDistanceCm={magnetDistanceCm}
          hairspringMaterial={hairspringMaterial}
          magneticFluxGauss={benchTelemetry.fluxGauss}
          magneticSpasmIntensity={benchTelemetry.spasmIntensity}
          isMagnetized={benchTelemetry.isMagnetized}
          mainspringCoilTightness={mainspringState.mainspringCoilTightness}
          movementPaused={movementPaused}
          resetSignal={resetSignal}
          onDirectCrownWind={onCrownWindTurns}
          onDirectPusherTop={onChronoStartStop}
          onDirectPusherBottom={onChronoFlybackReset}
          onMagnetDistanceChange={setMagnetDistanceCm}
          onHoverTargetChange={setHoverInfo}
          onCanvasReady={setWebglCanvas}
          onTourbillonAnchorUpdate={handleTourbillonAnchor}
          onGravityTiltChange={setGravityTiltDeg}
          onFpsTelemetry={setFpsTelemetry}
        />

        {/* Draggable 10x Master Watchmaker Optical Loupe Lens (Live 2.6x WebGL Magnification) */}
        <WatchmakerLoupeOverlay
          active={loupeActive}
          webglCanvas={webglCanvas}
          stageElement={stageBoxRef.current}
          initialAnchor={tourbAnchorRef.current}
          frequencyVph={activeCalibre.frequencyVph}
          frequencyHz={activeCalibre.frequencyHz}
          amplitudeDeg={benchTelemetry.amplitudeDeg}
          lumeNight={lumeNight}
          isMagnetized={benchTelemetry.isMagnetized}
        />

        {/* Dynamic Floating Geneva Brass Tooltip when Hovering 3D Crown / Pushers / Magnet */}
        {hoverInfo && hoverLabel && !loupeActive && (
          <div
            style={{
              left: `${Math.min((stageBoxRef.current?.clientWidth || 720) - 210, Math.max(12, hoverInfo.x + 14))}px`,
              top: `${Math.max(54, hoverInfo.y - 34)}px`,
            }}
            className="pointer-events-none absolute z-30 rounded-[2px] border border-[#d8b263]/80 bg-[#061811]/95 px-2.5 py-1 font-mono-tech text-[9.5px] font-semibold tracking-wider text-[#f7f3eb] shadow-xl backdrop-blur-md"
          >
            {hoverLabel}
          </div>
        )}

        {/* TOP BAR: Calibre & Winding Plaque (Left) + Master Workbench Mode Pills (Right) */}
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-20 flex flex-wrap items-start justify-between gap-2 sm:inset-x-3 sm:top-3">
          {/* Left: Calibre Telemetry + Live FPS Pill + Power Reserve Gauge + Direct Crown Wind Pill */}
          <div className="pointer-events-auto flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center gap-2 rounded-[2px] border border-[#b58931]/50 bg-[#061811]/86 px-2.5 py-1 backdrop-blur-md sm:px-3">
                <span
                  className={`beat-dot h-2 w-2 rounded-full ${
                    benchTelemetry.isMagnetized ? 'bg-[#f43f5e]' : 'bg-[#34d399]'
                  }`}
                />
                <span className="font-mono-tech text-[9.5px] font-semibold tracking-wider text-[#f7f3eb] sm:text-[10px]">
                  {activeCalibre.code} &bull; {activeCalibre.frequencyVph.toLocaleString('en-US')} VPH
                </span>
              </div>

              <span
                data-testid="stage-fps-pill"
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#b58931]/45 bg-[#061811]/86 px-2 py-1 font-mono-tech text-[9.5px] font-semibold tracking-wider text-[#e8c97e] backdrop-blur-md"
                title={language === 'vi' ? 'Nhịp khung hình 3D trực tiếp' : 'Live 3D frame telemetry'}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    fpsTelemetry.paused || movementPaused ? 'bg-[#d8b263]' : 'bg-[#34d399]'
                  }`}
                />
                <span>
                  {formatFpsTelemetry(
                    movementPaused ? { fps: 0, frameMs: 0, paused: true } : fpsTelemetry,
                  )}
                </span>
              </span>
            </div>

            {/* Power Reserve Micro-Bar + Tactile Wind Crown Button */}
            <div className="inline-flex items-center gap-2 self-start rounded-[2px] border border-[#b58931]/40 bg-[#061811]/84 px-2 py-1 backdrop-blur-md">
              <div className="flex flex-col">
                <div className="flex items-center justify-between gap-2 font-mono-tech text-[9px]">
                  <span className="tracking-wider uppercase text-[#c7bda9]">PR</span>
                  <span
                    data-testid="workbench-power-readout"
                    className="font-bold text-[#e8c97e]"
                  >
                    {powerReserveHours.toFixed(1)}h / {activeCalibre.powerReserveHours}h
                  </span>
                </div>
                <div className="mt-0.5 h-1 w-24 overflow-hidden rounded-full bg-[#1a3a2d] sm:w-28">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#b58931] to-[#f0cc96] transition-all duration-300"
                    style={{ width: `${reserveBarPct}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                data-testid="workbench-wind-btn"
                onClick={() => onCrownWindTurns(1)}
                title="Click or Drag 3D Crown to Wind (+3.5h per turn)"
                className="inline-flex items-center gap-1 rounded-[2px] border border-[#d8b263]/70 bg-[#12382a] px-2 py-1 font-mono-tech text-[9.5px] font-bold tracking-wider text-[#f7e3ad] uppercase transition hover:bg-[#b58931] hover:text-[#061811]"
              >
                <CrownWindIcon className="h-3 w-3" />
                <span>Wind</span>
              </button>
            </div>
          </div>

          {/* Right: Desktop 10x Loupe + 15,000G Magnet Lab + Lume Night + Time Warp */}
          {isDesktop && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                data-testid="loupe-toggle-btn"
                onClick={handleToggleLoupe}
                className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-1.5 font-mono-tech text-[9.5px] font-bold tracking-wider uppercase backdrop-blur-md transition sm:px-2.5 sm:text-[10px] ${
                  loupeActive
                    ? 'border-[#e8c97e] bg-[#b58931] text-[#061811] shadow-[0_0_16px_rgba(216,178,99,0.45)]'
                    : 'border-[#b58931]/50 bg-[#061811]/86 text-[#f2eadb] hover:border-[#e8c97e] hover:text-[#f7e3ad]'
                }`}
              >
                <LoupeIcon className="h-3.5 w-3.5" />
                <span>Loupe 10&times;</span>
              </button>

              <button
                type="button"
                data-testid="magnet-lab-toggle-btn"
                onClick={handleToggleMagnetLab}
                className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-1.5 font-mono-tech text-[9.5px] font-bold tracking-wider uppercase backdrop-blur-md transition sm:px-2.5 sm:text-[10px] ${
                  magnetLabActive
                    ? benchTelemetry.isMagnetized
                      ? 'border-[#fb7185] bg-[#9f1239] text-white shadow-[0_0_18px_rgba(225,29,72,0.5)]'
                      : 'border-[#22d3ee] bg-[#0e7490]/85 text-[#ecfeff] shadow-[0_0_16px_rgba(34,211,238,0.4)]'
                    : 'border-[#b58931]/50 bg-[#061811]/86 text-[#f2eadb] hover:border-[#22d3ee] hover:text-[#7ef9ff]'
                }`}
              >
                <MagnetIcon className="h-3.5 w-3.5" />
                <span>Magnet Lab</span>
              </button>

              <button
                type="button"
                data-testid="lume-night-btn"
                onClick={onToggleLume}
                className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-1.5 font-mono-tech text-[9.5px] font-semibold tracking-wider uppercase backdrop-blur-md transition sm:px-2.5 sm:text-[10px] ${
                  lumeNight
                    ? 'border-[#22d3ee] bg-[#0e7490]/40 text-[#7ef9ff]'
                    : 'border-[#b58931]/45 bg-[#061811]/86 text-[#e8e1d3] hover:border-[#22d3ee] hover:text-[#7ef9ff]'
                }`}
              >
                <MoonIcon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{copy.lumeNight}</span>
              </button>

              <div className="inline-flex items-center rounded-[2px] border border-[#b58931]/45 bg-[#061811]/86 p-0.5 backdrop-blur-md">
                {WARP_SPEEDS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => onChangeTimeWarp(spd)}
                    className={`rounded-[1px] px-1.5 py-1 font-mono-tech text-[9.5px] font-semibold transition ${
                      timeWarp === spd
                        ? 'bg-[#b58931] text-[#071912]'
                        : 'text-[#dfd7c8] hover:text-white'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* MID-RIGHT FLOATING WITSCHI 15,000G MINI-OSCILLOSCOPE HUD (Desktop only when Magnet Lab Active) */}
        {isDesktop && magnetLabActive && (
          <div className="pointer-events-none absolute top-14 right-3 z-20">
            <MiniWitschiOscilloscope
              telemetry={benchTelemetry}
              magnetDistanceCm={magnetDistanceCm}
              hairspringMaterial={hairspringMaterial}
              onChangeDistanceCm={setMagnetDistanceCm}
              onChangeHairspringMaterial={setHairspringMaterial}
              language={language}
            />
          </div>
        )}

        {/* Subtle On-Stage Direct Manipulation Hint Strip (Desktop, hidden while Loupe or Magnet Lab active) */}
        {isDesktop && !magnetLabActive && !loupeActive && (
          <div className="pointer-events-none absolute bottom-[74px] left-3 z-10 hidden items-center gap-2 rounded-[2px] border border-[#b58931]/25 bg-[#061811]/68 px-2.5 py-0.5 font-mono-tech text-[9px] tracking-wide text-[#cfc7b8] backdrop-blur-sm lg:inline-flex">
            <span className="text-[#e8c97e]">DIRECT 3D:</span>
            <span>Click/Drag 3H Crown</span>
            <span className="text-[#b58931]">&bull;</span>
            <span>Press 2H &amp; 4H Pushers</span>
            <span className="text-[#b58931]">&bull;</span>
            <span>Drag Watch to Orbit</span>
          </div>
        )}

        {/* BOTTOM HUD OVERLAY (Desktop inside 3D Vitrine Stage) */}
        {isDesktop && (
          <div className="pointer-events-auto absolute inset-x-3 bottom-3 z-20 flex flex-row items-end justify-between gap-2">
            {renderChronoPlaque(false)}
            {renderExplodedPlaque(false)}
          </div>
        )}
      </div>

      {/* MOBILE VELVET-EMERALD INSTRUMENT DOCK (< 640px only — keeps 3D watch 100% unobstructed at 390x844!) */}
      {!isDesktop && (
        <div className="flex flex-col gap-2">
          {/* Mobile Workbench Mode Rail */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="loupe-toggle-btn"
              onClick={handleToggleLoupe}
              className={`inline-flex items-center justify-center gap-1 rounded-[2px] border px-2 py-2 font-mono-tech text-[9.5px] font-bold tracking-wider uppercase transition ${
                loupeActive
                  ? 'border-[#e8c97e] bg-[#b58931] text-[#061811]'
                  : 'border-[#b58931]/50 bg-[#061811]/90 text-[#f2eadb]'
              }`}
            >
              <LoupeIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Loupe 10&times;</span>
            </button>

            <button
              type="button"
              data-testid="magnet-lab-toggle-btn"
              onClick={handleToggleMagnetLab}
              className={`inline-flex items-center justify-center gap-1 rounded-[2px] border px-2 py-2 font-mono-tech text-[9.5px] font-bold tracking-wider uppercase transition ${
                magnetLabActive
                  ? benchTelemetry.isMagnetized
                    ? 'border-[#fb7185] bg-[#9f1239] text-white'
                    : 'border-[#22d3ee] bg-[#0e7490] text-[#ecfeff]'
                  : 'border-[#b58931]/50 bg-[#061811]/90 text-[#f2eadb]'
              }`}
            >
              <MagnetIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Magnet</span>
            </button>

            <button
              type="button"
              data-testid="lume-night-btn"
              onClick={onToggleLume}
              className={`inline-flex items-center justify-center gap-1 rounded-[2px] border px-2 py-2 font-mono-tech text-[9.5px] font-semibold tracking-wider uppercase transition ${
                lumeNight
                  ? 'border-[#22d3ee] bg-[#0e7490]/50 text-[#7ef9ff]'
                  : 'border-[#b58931]/50 bg-[#061811]/90 text-[#e8e1d3]'
              }`}
            >
              <MoonIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Lume</span>
            </button>
          </div>

          {magnetLabActive && (
            <MiniWitschiOscilloscope
              telemetry={benchTelemetry}
              magnetDistanceCm={magnetDistanceCm}
              hairspringMaterial={hairspringMaterial}
              onChangeDistanceCm={setMagnetDistanceCm}
              onChangeHairspringMaterial={setHairspringMaterial}
              language={language}
              compact
            />
          )}
          {renderChronoPlaque(true)}
          {renderExplodedPlaque(true)}
        </div>
      )}
    </div>
  );
}

export default WatchmakerStageWorkbench;
