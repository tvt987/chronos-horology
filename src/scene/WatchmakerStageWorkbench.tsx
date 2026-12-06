import {
  Suspense,
  lazy,
  memo,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CinemaTourIcon,
  CrownWindIcon,
  FlagIcon,
  FlybackIcon,
  LayersIcon,
  LoupeIcon,
  MagnetIcon,
  MoonIcon,
  PauseIcon,
  PlayIcon,
  ResetIcon,
  ShieldCheckIcon,
  SunIcon,
} from '../components/Icons';
import { getCalibreById } from '../data/horologyCatalog';
import type { I18nCopy } from '../data/i18n';
import {
  ATELIER_PHASE_ORDER,
  advanceAtelierDirector,
  createInitialAtelierDirectorState,
  getAtelierPhaseLabel,
  getAtelierPhaseSpec,
  selectAtelierPhase,
  toggleAtelierAutoCycle,
  type AtelierActivityDirectorState,
  type AtelierPhaseId,
} from '../engines/atelierActivityDirector';
import { formatChronoTime } from '../engines/horologyEngine';
import {
  HOROLOGY_TOUR_STOPS,
  getHorologyTourStop,
  getHorologyTourStopLabel,
  getHorologyTourStopShortLabel,
  getHorologyTourStopSubtitle,
} from '../engines/horologyTourEngine';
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
import {
  TourbillonStage3D,
  type ProjectedAnchor2D,
  type StageHoverInfo,
} from './TourbillonStage3D';

const MiniWitschiOscilloscope = lazy(() => import('./MiniWitschiOscilloscope'));
const WatchmakerLoupeOverlay = lazy(() => import('./WatchmakerLoupeOverlay'));

const WARP_SPEEDS: TimeWarpSpeed[] = [1, 60, 3600];

interface WatchmakerStageWorkbenchProps {
  config: WatchConfiguration;
  cameraPreset: CameraPresetId;
  explodeProgress: number;
  selectedAnatomyLayer: number;
  lumeNight: boolean;
  daylightSalon: boolean;
  magnetLabActive: boolean;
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
  manualCameraSeq?: number;
  onStartGuidedTour?: () => void;
  onChangeTimeWarp: (speed: TimeWarpSpeed) => void;
  onToggleLume: () => void;
  onToggleDaylightSalon: () => void;
  onToggleMagnetLab: () => void;
  onExplodeChange: (val: number) => void;
  onCrownWindTurns: (turns: number) => void;
  onChronoStartStop: () => void;
  onChronoFlybackReset: () => void;
  onChronoSplitLap: () => void;
}

export const WatchmakerStageWorkbench = memo(function WatchmakerStageWorkbench({
  config,
  cameraPreset,
  explodeProgress,
  selectedAnatomyLayer,
  lumeNight,
  daylightSalon,
  magnetLabActive,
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
  manualCameraSeq = 0,
  onStartGuidedTour,
  onChangeTimeWarp,
  onToggleLume,
  onToggleDaylightSalon,
  onToggleMagnetLab,
  onExplodeChange,
  onCrownWindTurns,
  onChronoStartStop,
  onChronoFlybackReset,
  onChronoSplitLap,
}: WatchmakerStageWorkbenchProps) {
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const fpsTextRef = useRef<HTMLSpanElement | null>(null);
  const postRenderHookRef = useRef<(() => void) | null>(null);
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

  const [loupeActive, setLoupeActive] = useState(false);
  const [magnetDistanceCm, setMagnetDistanceCm] = useState(1.2);
  const [hairspringMaterial, setHairspringMaterial] =
    useState<BenchHairspringMaterial>('nivarox-steel');
  const [gravityTiltDeg, setGravityTiltDeg] = useState(0);
  const [hoverInfo, setHoverInfo] = useState<StageHoverInfo | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(1.0);
  const [localExplode, setLocalExplode] = useState<number>(explodeProgress);
  const [tourActive, setTourActive] = useState(false);
  const [tourStopIndex, setTourStopIndex] = useState(0);
  const [tourJumpSeq, setTourJumpSeq] = useState(0);
  const [directorState, setDirectorState] = useState<AtelierActivityDirectorState>(() =>
    createInitialAtelierDirectorState(),
  );
  const directorStateRef = useRef<AtelierActivityDirectorState>(directorState);
  directorStateRef.current = directorState;

  useEffect(() => {
    setLocalExplode(explodeProgress);
  }, [explodeProgress]);

  useEffect(() => {
    setZoomScale(1.0);
  }, [cameraPreset, magnetLabActive, resetSignal]);

  // Cancel Guided Tour cleanly when user selects a manual camera preset, resets camera, or opens Magnet Lab / Exploded view
  useEffect(() => {
    if (manualCameraSeq > 0) {
      setTourActive(false);
    }
  }, [manualCameraSeq]);

  useEffect(() => {
    if (resetSignal > 0 || magnetLabActive || explodeProgress >= 0.08) {
      setTourActive(false);
    }
  }, [resetSignal, magnetLabActive, explodeProgress]);

  // Sync Maître Horloger bench choreography cleanly to active Guided Tour stop
  useEffect(() => {
    if (!tourActive) return;
    const stop = getHorologyTourStop(tourStopIndex);
    startTransition(() => {
      setDirectorState((prev) => {
        const next = selectAtelierPhase(prev, stop.atelierPhase);
        directorStateRef.current = next;
        return next;
      });
    });
  }, [tourActive, tourStopIndex]);

  // Low-overhead Auto-Cycle scheduler (0 rAF setState; commits React update ONLY on phase switch)
  useEffect(() => {
    if (!directorState.autoCycle || movementPaused || tourActive) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const cur = directorStateRef.current;
      const next = advanceAtelierDirector(cur, 0.25);
      directorStateRef.current = next;
      if (next.activePhase !== cur.activePhase) {
        startTransition(() => {
          setDirectorState(next);
        });
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [directorState.autoCycle, movementPaused, tourActive]);

  const activePhaseSpec = getAtelierPhaseSpec(directorState.activePhase);
  const activeTourStop = getHorologyTourStop(tourStopIndex);

  const handleToggleGuidedTour = useCallback(() => {
    setTourActive((prev) => {
      const next = !prev;
      if (next) {
        setLoupeActive(false);
        setZoomScale(1.0);
        setTourStopIndex(0);
        setTourJumpSeq((s) => s + 1);
        onStartGuidedTour?.();
      }
      return next;
    });
  }, [onStartGuidedTour]);

  const handleSelectTourStop = useCallback(
    (stopIdx: number) => {
      setLoupeActive(false);
      setZoomScale(1.0);
      setTourStopIndex(stopIdx);
      setTourJumpSeq((s) => s + 1);
      if (!tourActive) {
        setTourActive(true);
        onStartGuidedTour?.();
      }
    },
    [onStartGuidedTour, tourActive],
  );

  const handleTourStopAutoChange = useCallback((nextIdx: number) => {
    startTransition(() => {
      setTourStopIndex(nextIdx);
    });
  }, []);

  const handleUserInterruptTour = useCallback(() => {
    setTourActive(false);
  }, []);

  const handleSelectAtelierPhase = useCallback((phaseId: AtelierPhaseId) => {
    setDirectorState((prev) => {
      const next = selectAtelierPhase(prev, phaseId);
      directorStateRef.current = next;
      return next;
    });
  }, []);

  const handleToggleAutoCycle = useCallback(() => {
    setDirectorState((prev) => {
      const next = toggleAtelierAutoCycle(prev);
      directorStateRef.current = next;
      return next;
    });
  }, []);

  const registerPostRenderHook = useCallback((fn: (() => void) | null) => {
    postRenderHookRef.current = fn;
  }, []);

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

  const handleZoomIn = () => {
    setZoomScale((z) => Math.max(0.68, Number((z - 0.1).toFixed(2))));
  };

  const handleZoomOut = () => {
    setZoomScale((z) => Math.min(1.42, Number((z + 0.1).toFixed(2))));
  };

  const chronoRunning = chronoStatus === 'RUNNING';
  const reserveBarPct = Math.min(100, Math.max(0, mainspringState.reservePct));

  // Dynamic HUD status text pill (Rule 7: domMutated: true across all lighting/view/lab switches!)
  const stageModeLabel = useMemo(() => {
    if (tourActive) {
      const stopTitle = getHorologyTourStopShortLabel(activeTourStop, language).toUpperCase();
      return `TOUR ${activeTourStop.stepNumber}/${HOROLOGY_TOUR_STOPS.length} · ${stopTitle}`;
    }
    if (magnetLabActive) {
      return language === 'vi'
        ? `LAB TỪ TRƯỜNG · ${benchTelemetry.fluxGauss.toLocaleString('en-US')} G`
        : `MAGNET LAB · ${benchTelemetry.fluxGauss.toLocaleString('en-US')} G`;
    }
    if (lumeNight) {
      return language === 'vi' ? 'DẠ QUANG BGW9 · ĐÀI QUAN SÁT' : 'LUME NIGHT · BGW9 OBSERVATORY';
    }
    if (localExplode >= 0.08) {
      return language === 'vi'
        ? `TÁCH 7 LỚP MÁY · ${Math.round(localExplode * 100)}%`
        : `7-LAYER EXPLODED · ${Math.round(localExplode * 100)}%`;
    }
    if (daylightSalon) {
      return language === 'vi' ? 'SALON ÁNH SÁNG NGÀY · GENÈVE' : 'DAYLIGHT SALON · GENÈVE';
    }
    const phaseLabel = getAtelierPhaseLabel(directorState.activePhase, language).toUpperCase();
    return `${phaseLabel} · ${activePhaseSpec.rateDisplayText}${zoomScale !== 1 ? ` · ${Math.round((1 / zoomScale) * 100)}%` : ''}`;
  }, [
    tourActive,
    activeTourStop,
    magnetLabActive,
    benchTelemetry.fluxGauss,
    lumeNight,
    localExplode,
    daylightSalon,
    directorState.activePhase,
    activePhaseSpec.rateDisplayText,
    zoomScale,
    language,
  ]);

  const hoverLabel = (() => {
    if (!hoverInfo) return null;
    if (hoverInfo.target === 'crown') {
      return language === 'vi'
        ? `3H NÚM VẶN • Lên Cót (${powerReserveHours.toFixed(1)}h / ${activeCalibre.powerReserveHours}h)`
        : `3H CROWN • Wind Barrel (${powerReserveHours.toFixed(1)}h / ${activeCalibre.powerReserveHours}h)`;
    }
    if (hoverInfo.target === 'pusher-top') {
      return language === 'vi'
        ? `2H NÚT BẤM • ${chronoRunning ? 'Dừng' : 'Chạy'} Bấm Giờ (${chronoStatus})`
        : `2H PUSHER • ${chronoRunning ? 'Stop' : 'Start'} Chrono (${chronoStatus})`;
    }
    if (hoverInfo.target === 'pusher-bottom') {
      return language === 'vi'
        ? '4H NÚT BẤM • Flyback Đặt Lại Tức Thì'
        : '4H PUSHER • Instant Flyback Reset';
    }
    return language === 'vi'
      ? `NAM CHÂM NdFeB • ${magnetDistanceCm.toFixed(1)} cm (${benchTelemetry.fluxGauss.toLocaleString('en-US')} G)`
      : `NdFeB MAGNET • ${magnetDistanceCm.toFixed(1)} cm (${benchTelemetry.fluxGauss.toLocaleString('en-US')} G)`;
  })();

  const chronoTenthText = (() => {
    const safe = Math.max(0, Math.floor(chronoElapsedMs));
    const mins = Math.floor(safe / 60000);
    const secs = Math.floor((safe % 60000) / 1000);
    const tenths = Math.floor((safe % 1000) / 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  })();

  // Zero (Rule 11): crisp semi-opaque architectural plaques
  const renderChronoPlaque = (isMobileDock: boolean) => (
    <div
      className={`flex flex-wrap items-center gap-1.5 rounded-[2px] border border-[#b58931]/50 bg-[#061811]/92 ${
        isMobileDock ? 'w-full justify-between px-2.5 py-2' : 'px-3 py-1.5'
      }`}
    >
      <div className="mr-1">
        <div className="flex items-center gap-1.5">
          <span className="font-mono-tech text-[8.5px] tracking-[0.14em] uppercase text-[#c7bda9]">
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
            {language === 'vi'
              ? chronoRunning
                ? 'CH\u1ea0Y'
                : chronoStatus === 'STOPPED'
                  ? 'D\u1eeaNG'
                  : 'CH\u1edc'
              : chronoStatus}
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
          <span>{chronoRunning ? copy.chronoPause : language === 'vi' ? '2H Ch\u1ea1y' : '2H Start'}</span>
        </button>

        <button
          type="button"
          data-testid="chrono-reset-btn"
          onClick={onChronoFlybackReset}
          title="4H Flyback Reset Pusher"
          className="inline-flex items-center gap-1 rounded-[2px] border border-[#b58931]/55 bg-[#0d2b20] px-2 py-1.5 font-mono-tech text-[10px] font-semibold tracking-wider text-[#f7f3eb] transition hover:border-[#d8b263]"
        >
          <FlybackIcon className="h-3 w-3 text-[#d8b263]" />
          <span>{language === 'vi' ? '4H \u0110\u1eb7t L\u1ea1i' : '4H Flyback'}</span>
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
      className={`flex items-center gap-2.5 rounded-[2px] border border-[#b58931]/50 bg-[#061811]/92 ${
        isMobileDock ? 'w-full px-3 py-2' : 'min-w-[224px] px-3 py-1.5'
      }`}
    >
      <LayersIcon className="h-4 w-4 shrink-0 text-[#d8b263]" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between font-mono-tech text-[10px]">
          <span className="tracking-wider uppercase text-[#c7bda9]">
            {copy.explodedLabel}
          </span>
          <span data-testid="explode-pct" className="font-bold text-[#e8c97e]">
            {Math.round(localExplode * 100)}%
          </span>
        </div>
        <input
          type="range"
          data-testid="explode-slider"
          aria-label={copy.explodedLabel}
          min={0}
          max={1}
          step={0.01}
          value={localExplode}
          onChange={(e) => {
            const nextVal = Number(e.target.value);
            setLocalExplode(nextVal);
            startTransition(() => {
              onExplodeChange(nextVal);
            });
          }}
          className="horology-slider-vitrine mt-1"
        />
      </div>
    </div>
  );

  const renderPhaseIcon = (phaseId: AtelierPhaseId) => {
    if (phaseId === 'loupe-inspect') return <LoupeIcon className="h-3 w-3 shrink-0" />;
    if (phaseId === 'regulate-beat') return <CrownWindIcon className="h-3 w-3 shrink-0" />;
    if (phaseId === 'gauss-shield') return <MagnetIcon className="h-3 w-3 shrink-0" />;
    return <ShieldCheckIcon className="h-3 w-3 shrink-0" />;
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Persistent Single-Canvas 3D Geneva Master-Watchmaker Salon Bench Stage */}
      <div
        ref={stageBoxRef}
        className="relative h-[396px] w-full overflow-hidden rounded-[2px] border border-[#b58931]/45 bg-[#081c15] sm:h-[536px] lg:h-[568px]"
      >
        <TourbillonStage3D
          config={config}
          cameraPreset={cameraPreset}
          explodeProgress={localExplode}
          lumeNight={lumeNight}
          daylightSalon={daylightSalon}
          timeWarp={timeWarp}
          powerReserveHours={powerReserveHours}
          chronoElapsedMs={chronoElapsedMs}
          windPulseCount={windPulseCount}
          pusherTopPulseCount={pusherTopPulseCount}
          pusherBottomPulseCount={pusherBottomPulseCount}
          theme={theme}
          focusedLayer={localExplode > 0.05 ? selectedAnatomyLayer : null}
          magnetLabActive={magnetLabActive}
          magnetDistanceCm={magnetDistanceCm}
          hairspringMaterial={hairspringMaterial}
          magneticFluxGauss={benchTelemetry.fluxGauss}
          magneticSpasmIntensity={benchTelemetry.spasmIntensity}
          isMagnetized={benchTelemetry.isMagnetized}
          mainspringCoilTightness={mainspringState.mainspringCoilTightness}
          atelierPhase={directorState.activePhase}
          tourActive={tourActive}
          tourStopIndex={tourStopIndex}
          tourJumpSeq={tourJumpSeq}
          movementPaused={movementPaused}
          resetSignal={resetSignal}
          zoomScale={zoomScale}
          onZoomScaleChange={setZoomScale}
          onTourStopChange={handleTourStopAutoChange}
          onUserInterruptTour={handleUserInterruptTour}
          fpsTextRef={fpsTextRef}
          postRenderHookRef={postRenderHookRef}
          onDirectCrownWind={onCrownWindTurns}
          onDirectPusherTop={onChronoStartStop}
          onDirectPusherBottom={onChronoFlybackReset}
          onMagnetDistanceChange={setMagnetDistanceCm}
          onHoverTargetChange={setHoverInfo}
          onCanvasReady={setWebglCanvas}
          onTourbillonAnchorUpdate={handleTourbillonAnchor}
          onGravityTiltChange={setGravityTiltDeg}
        />

        {/* Draggable 10x Master Watchmaker Optical Loupe Lens (Lazy-loaded on demand) */}
        {loupeActive && (
          <Suspense fallback={null}>
            <WatchmakerLoupeOverlay
              active={loupeActive}
              webglCanvas={webglCanvas}
              stageElement={stageBoxRef.current}
              initialAnchor={tourbAnchorRef.current}
              frequencyVph={activeCalibre.frequencyVph}
              frequencyHz={activeCalibre.frequencyHz}
              amplitudeDeg={benchTelemetry.amplitudeDeg}
              lumeNight={lumeNight}
              daylightSalon={daylightSalon}
              isMagnetized={benchTelemetry.isMagnetized}
              registerPostRenderHook={registerPostRenderHook}
            />
          </Suspense>
        )}

        {/* Dynamic Geneva Brass Callout Tooltip on 3D Hover */}
        {hoverInfo && hoverLabel && !loupeActive && (
          <div
            style={{
              left: `${Math.min((stageBoxRef.current?.clientWidth || 720) - 240, Math.max(12, hoverInfo.x + 14))}px`,
              top: `${Math.max(56, hoverInfo.y - 34)}px`,
            }}
            className="pointer-events-none absolute z-30 rounded-[2px] border border-[#d8b263]/85 bg-[#061811]/95 px-2.5 py-1 font-mono-tech text-[9.5px] font-semibold tracking-wider text-[#f7f3eb] shadow-xl"
          >
            {hoverLabel}
          </div>
        )}

        {/* TOP-LEFT TELEMETRY STACK (Decoupled from right mode toolbar so top row NEVER wraps!) */}
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-20 sm:inset-x-3 sm:top-3">
          <div className="pointer-events-auto flex flex-col gap-1.5 self-start">
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#b58931]/55 bg-[#061811]/92 px-2.5 py-1">
                <span
                  className={`beat-dot h-2 w-2 rounded-full ${
                    benchTelemetry.isMagnetized ? 'bg-[#f43f5e]' : 'bg-[#34d399]'
                  }`}
                />
                <span className="font-mono-tech text-[9.5px] font-semibold tracking-wider text-[#f7f3eb] sm:text-[10px]">
                  {activeCalibre.code} &bull; {activeCalibre.frequencyVph.toLocaleString('en-US')} VPH
                </span>
              </div>

              {/* Rule 3 + Rule 14 Unified Direct-DOM FPS Pill (0 rAF setState!) */}
              <span
                data-testid="stage-fps-pill"
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#b58931]/50 bg-[#061811]/92 px-2 py-1 font-mono-tech text-[9.5px] font-semibold tracking-wider text-[#e8c97e]"
                title={language === 'vi' ? 'Nhịp khung hình 3D trực tiếp' : 'Live 3D frame telemetry'}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    movementPaused ? 'bg-[#d8b263]' : 'bg-[#34d399]'
                  }`}
                />
                <span ref={fpsTextRef}>WARMUP | SW</span>
              </span>

            </div>

            {/* Power Reserve Micro-Bar + Tactile Wind + Zoom +/- + Mode Pill */}
            <div className="inline-flex flex-wrap items-center gap-1.5 self-start">
              <div className="inline-flex items-center gap-2 rounded-[2px] border border-[#b58931]/45 bg-[#061811]/92 px-2 py-1">
                <div className="flex flex-col">
                  <div className="flex items-center justify-between gap-2 font-mono-tech text-[9px]">
                    <span className="tracking-wider uppercase text-[#c7bda9]">
                      {language === 'vi' ? 'C\u00f3t' : 'PR'}
                    </span>
                    <span
                      data-testid="workbench-power-readout"
                      className="font-bold text-[#e8c97e]"
                    >
                      {powerReserveHours.toFixed(1)}h / {activeCalibre.powerReserveHours}h
                    </span>
                  </div>
                  <div className="mt-0.5 h-1 w-22 overflow-hidden rounded-full bg-[#1a3a2d] sm:w-26">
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
                  <span>{language === 'vi' ? 'Lên Cót' : 'Wind'}</span>
                </button>
              </div>

              {/* Rule 12 Explicit +/- Camera Zoom Controls */}
              <div
                className="inline-flex items-center rounded-[2px] border border-[#b58931]/45 bg-[#061811]/92 p-0.5 font-mono-tech text-[10px]"
                title={language === 'vi' ? 'Thu phóng 3D (hoặc Ctrl + Lăn chuột)' : '3D Zoom (or Ctrl + Scroll)'}
              >
                <button
                  type="button"
                  data-testid="stage-zoom-out-btn"
                  aria-label={language === 'vi' ? 'Thu nhỏ 3D' : 'Zoom out 3D'}
                  onClick={handleZoomOut}
                  className="h-6 w-6 rounded-[1px] font-bold text-[#dfd7c8] transition hover:bg-[#143d2e] hover:text-white"
                >
                  &minus;
                </button>
                <button
                  type="button"
                  data-testid="stage-zoom-in-btn"
                  aria-label={language === 'vi' ? 'Phóng to 3D' : 'Zoom in 3D'}
                  onClick={handleZoomIn}
                  className="h-6 w-6 rounded-[1px] font-bold text-[#dfd7c8] transition hover:bg-[#143d2e] hover:text-white"
                >
                  +
                </button>
              </div>

              {/* Rule 7 Live Mode Status Pill */}
              <span
                data-testid="stage-mode-pill"
                className="hidden items-center rounded-[2px] border border-[#b58931]/45 bg-[#0b241a]/92 px-2 py-1 font-mono-tech text-[9.5px] font-semibold tracking-wider text-[#ebd39c] md:inline-flex"
              >
                {stageModeLabel}
              </span>
            </div>
          </div>

          {/* Right: Independently anchored single-row desktop mode toolbar (0 wrap!) */}
          {isDesktop && (
            <div className="pointer-events-auto absolute top-0 right-0 flex items-center justify-end gap-1.5 whitespace-nowrap">
              <button
                type="button"
                data-testid="guided-tour-btn"
                aria-pressed={tourActive}
                title={
                  language === 'vi'
                    ? 'Tour Camera 4 \u0110i\u1ec3m \u0110\u1ed3ng H\u1ed3 Th\u1ee5y S\u0129'
                    : '4-Stop Guided Cinematic Horology Camera Tour'
                }
                onClick={handleToggleGuidedTour}
                className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-1.5 font-mono-tech text-[9.5px] font-bold tracking-wider uppercase transition sm:px-2.5 sm:text-[10px] cursor-pointer ${
                  tourActive
                    ? 'border-[#f0cc7e] bg-[#b58931] text-[#061811] shadow-sm'
                    : 'border-[#b58931]/65 bg-[#0a261b]/94 text-[#ebd39c] hover:border-[#e8c97e] hover:bg-[#12382a] hover:text-white'
                }`}
              >
                <CinemaTourIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Tour</span>
              </button>

              <button
                type="button"
                data-testid="daylight-salon-btn"
                onClick={onToggleDaylightSalon}
                className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-1.5 font-mono-tech text-[9.5px] font-semibold tracking-wider uppercase transition sm:px-2.5 sm:text-[10px] ${
                  daylightSalon
                    ? 'border-[#e8c97e] bg-[#f4ecdc] text-[#171513]'
                    : 'border-[#b58931]/50 bg-[#061811]/92 text-[#f2eadb] hover:border-[#e8c97e] hover:text-[#f7e3ad]'
                }`}
              >
                <SunIcon className="h-3.5 w-3.5" />
                <span>
                  {language === 'vi' ? 'Salon Ng\u00e0y' : 'Daylight'}
                  {language === 'en' && <span className="hidden xl:inline"> Salon</span>}
                </span>
              </button>

              <button
                type="button"
                data-testid="lume-night-btn"
                onClick={onToggleLume}
                className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-1.5 font-mono-tech text-[9.5px] font-semibold tracking-wider uppercase transition sm:px-2.5 sm:text-[10px] ${
                  lumeNight
                    ? 'border-[#22d3ee] bg-[#0e7490] text-[#ecfeff]'
                    : 'border-[#b58931]/50 bg-[#061811]/92 text-[#e8e1d3] hover:border-[#22d3ee] hover:text-[#7ef9ff]'
                }`}
              >
                <MoonIcon className="h-3.5 w-3.5" />
                <span>{copy.lumeNight}</span>
              </button>

              <button
                type="button"
                data-testid="loupe-toggle-btn"
                onClick={() => setLoupeActive((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-1.5 font-mono-tech text-[9.5px] font-bold tracking-wider uppercase transition sm:px-2.5 sm:text-[10px] ${
                  loupeActive
                    ? 'border-[#e8c97e] bg-[#b58931] text-[#061811]'
                    : 'border-[#b58931]/50 bg-[#061811]/92 text-[#f2eadb] hover:border-[#e8c97e] hover:text-[#f7e3ad]'
                }`}
              >
                <LoupeIcon className="h-3.5 w-3.5" />
                <span>Loupe 10&times;</span>
              </button>

              <button
                type="button"
                data-testid="magnet-lab-toggle-btn"
                onClick={onToggleMagnetLab}
                className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-1.5 font-mono-tech text-[9.5px] font-bold tracking-wider uppercase transition sm:px-2.5 sm:text-[10px] ${
                  magnetLabActive
                    ? benchTelemetry.isMagnetized
                      ? 'border-[#fb7185] bg-[#9f1239] text-white'
                      : 'border-[#22d3ee] bg-[#0e7490] text-[#ecfeff]'
                    : 'border-[#b58931]/50 bg-[#061811]/92 text-[#f2eadb] hover:border-[#22d3ee] hover:text-[#7ef9ff]'
                }`}
              >
                <MagnetIcon className="h-3.5 w-3.5" />
                <span>{language === 'vi' ? 'Lab Từ Trường' : 'Magnet Lab'}</span>
              </button>

              <div className="inline-flex items-center rounded-[2px] border border-[#b58931]/50 bg-[#061811]/92 p-0.5">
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

        {/* MID-RIGHT FLOATING WITSCHI 15,000G MINI-OSCILLOSCOPE HUD (Lazy-loaded on demand) */}
        {isDesktop && magnetLabActive && (
          <div className="pointer-events-none absolute top-14 right-3 z-20">
            <Suspense fallback={null}>
              <MiniWitschiOscilloscope
                telemetry={benchTelemetry}
                magnetDistanceCm={magnetDistanceCm}
                hairspringMaterial={hairspringMaterial}
                onChangeDistanceCm={setMagnetDistanceCm}
                onChangeHairspringMaterial={setHairspringMaterial}
                language={language}
              />
            </Suspense>
          </div>
        )}

        {/* WAVE 19C: 4-STOP GUIDED CINEMATIC HOROLOGY TOUR RIBBON (Opaque architectural plaque) */}
        {isDesktop && tourActive && !magnetLabActive && (
          <div
            data-testid="horology-tour-ribbon"
            className="pointer-events-auto absolute inset-x-3 bottom-[68px] z-20 flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#d8b263]/75 bg-[#061811]/95 px-3 py-1.5 shadow-xl"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex shrink-0 items-center gap-1 rounded-[1px] border border-[#d8b263]/70 bg-[#b58931]/25 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold tracking-[0.14em] uppercase text-[#f0cc7e]">
                  TOUR {activeTourStop.stepNumber}/{HOROLOGY_TOUR_STOPS.length}
                </span>
                <span
                  data-testid="tour-active-stop-title"
                  className="truncate font-serif-luxury text-[15px] font-semibold tracking-wide text-[#fffdf9]"
                >
                  {getHorologyTourStopLabel(activeTourStop, language)}
                </span>
              </div>
              <p className="mt-0.5 truncate font-mono-tech text-[9.5px] text-[#cfc7b8]">
                {getHorologyTourStopSubtitle(activeTourStop, language)}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {HOROLOGY_TOUR_STOPS.map((stop) => {
                const isCurrent = stop.index === tourStopIndex;
                return (
                  <button
                    key={stop.id}
                    type="button"
                    data-testid={`tour-stop-${stop.index}`}
                    aria-pressed={isCurrent}
                    onClick={() => handleSelectTourStop(stop.index)}
                    className={`rounded-[2px] border px-2 py-1 font-mono-tech text-[9px] font-semibold tracking-wide whitespace-nowrap transition cursor-pointer ${
                      isCurrent
                        ? 'border-[#f0cc7e] bg-[#b58931] text-[#061811]'
                        : 'border-[#b58931]/40 bg-[#0b251b] text-[#dfd7c8] hover:border-[#d8b263] hover:text-white'
                    }`}
                  >
                    {getHorologyTourStopShortLabel(stop, language)}
                  </button>
                );
              })}
              <button
                type="button"
                data-testid="tour-stop-close-btn"
                onClick={handleToggleGuidedTour}
                className="ml-1 rounded-[2px] border border-[#b58931]/45 bg-[#082017] px-2 py-1 font-mono-tech text-[9px] font-semibold tracking-wider uppercase text-[#c7bda9] transition hover:border-[#d8b263] hover:text-white cursor-pointer"
              >
                {language === 'vi' ? 'D\u1eebng' : 'Stop'}
              </button>
            </div>
          </div>
        )}

        {/* On-Stage Direct Manipulation & Ctrl+Scroll Hint Strip */}
        {isDesktop && !magnetLabActive && !loupeActive && !tourActive && (
          <div className="pointer-events-none absolute bottom-[64px] left-3 z-10 hidden items-center gap-2 rounded-[2px] border border-[#b58931]/35 bg-[#061811]/88 px-2.5 py-0.5 font-mono-tech text-[9px] tracking-wide text-[#cfc7b8] xl:inline-flex">
            <span className="text-[#e8c97e]">
              {language === 'vi' ? 'TƯƠNG TÁC 3D:' : 'DIRECT 3D:'}
            </span>
            <span>{language === 'vi' ? 'Núm 3H Lên Cót' : '3H Crown Wind'}</span>
            <span className="text-[#b58931]">&bull;</span>
            <span>{language === 'vi' ? 'Nút 2H/4H Bấm Giờ' : '2H/4H Pushers'}</span>
            <span className="text-[#b58931]">&bull;</span>
            <span>{language === 'vi' ? 'Ctrl+Lăn Thu Phóng' : 'Ctrl+Scroll Zoom'}</span>
          </div>
        )}

        {/* BOTTOM HUD OVERLAY (Desktop) */}
        {isDesktop && (
          <div className="pointer-events-auto absolute inset-x-3 bottom-2.5 z-20 flex flex-row items-end justify-between gap-2">
            {renderChronoPlaque(false)}
            {renderExplodedPlaque(false)}
          </div>
        )}
      </div>

      {/* WAVE 18 LIVING WORLD: GENEVA BENCH ACTIVITY BAR (Maître Horloger 4-Phase Director) */}
      <div
        data-testid="geneva-bench-activity-bar"
        className="flex flex-col gap-1.5 rounded-[2px] border border-[#b58931]/55 bg-[#061811]/96 px-2.5 py-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2"
      >
        {/* Left: Maître Horloger Live Status + Active Rate */}
        <div className="flex min-w-0 items-center justify-between gap-2 sm:justify-start">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="beat-dot h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: activePhaseSpec.accentHex }}
              aria-hidden="true"
            />
            <span className="truncate font-mono-tech text-[9px] font-bold tracking-[0.14em] uppercase text-[#e8c97e]">
              {language === 'vi' ? 'NGH\u1ec6 NH\u00c2N GEN\u00c8VE' : 'MA\u00ceTRE HORLOGER'}
            </span>
            <span
              data-testid="atelier-phase-rate"
              className="shrink-0 rounded-[1px] border border-[#b58931]/45 bg-[#0d2b20] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#f7f3eb]"
            >
              {activePhaseSpec.rateDisplayText}
            </span>
          </div>

          {/* Mobile Auto-Cycle toggle aligned neatly on header row */}
          <button
            type="button"
            data-testid="atelier-autocycle-mobile-btn"
            aria-pressed={directorState.autoCycle}
            onClick={handleToggleAutoCycle}
            className={`inline-flex shrink-0 items-center gap-1 rounded-[2px] border px-2 py-1 font-mono-tech text-[9px] font-semibold tracking-wider uppercase transition sm:hidden ${
              directorState.autoCycle
                ? 'border-[#34d399]/75 bg-[#0d3527] text-[#a7f3d0]'
                : 'border-[#b58931]/40 bg-[#082017] text-[#c7bda9]'
            }`}
          >
            <ResetIcon className="h-3 w-3 shrink-0" />
            <span>{language === 'vi' ? 'T\u1ef1 \u0110\u1ed9ng' : 'Auto'}</span>
          </button>
        </div>

        {/* Center: 4 Interactive Horological Choreography Phase Buttons */}
        <div
          role="group"
          aria-label={language === 'vi' ? 'Chu tr\u00ecnh ch\u1ebf t\u00e1c Geneva' : 'Geneva Bench Activity Phases'}
          className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-1 sm:items-center sm:justify-center sm:gap-1.5"
        >
          {ATELIER_PHASE_ORDER.map((phaseId) => {
            const active = directorState.activePhase === phaseId;
            const label = getAtelierPhaseLabel(phaseId, language);
            const spec = getAtelierPhaseSpec(phaseId);
            return (
              <button
                key={phaseId}
                type="button"
                data-testid={`atelier-phase-${phaseId}`}
                aria-pressed={active}
                title={language === 'vi' ? spec.summaryVi : spec.summaryEn}
                onClick={() => handleSelectAtelierPhase(phaseId)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-[2px] border px-2 py-1.5 font-mono-tech text-[9.5px] tracking-wide whitespace-nowrap transition sm:px-2.5 sm:py-1 ${
                  active
                    ? 'border-[#f0cc7e] bg-[#b58931] font-bold text-[#061811] shadow-sm'
                    : 'border-[#b58931]/35 bg-[#0b251b] font-medium text-[#e5ded0] hover:border-[#d8b263] hover:bg-[#12382a] hover:text-white'
                }`}
              >
                {renderPhaseIcon(phaseId)}
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Desktop Auto-Cycle Toggle */}
        <button
          type="button"
          data-testid="atelier-autocycle-btn"
          aria-pressed={directorState.autoCycle}
          onClick={handleToggleAutoCycle}
          title={
            language === 'vi'
              ? 'T\u1ef1 \u0111\u1ed9ng lu\u00e2n chuy\u1ec3n 4 c\u00f4ng \u0111o\u1ea1n ch\u1ebf t\u00e1c'
              : 'Auto-cycle all 4 watchmaker bench choreography phases'
          }
          className={`hidden shrink-0 items-center gap-1.5 rounded-[2px] border px-2 py-1 font-mono-tech text-[9.5px] font-semibold tracking-wider uppercase whitespace-nowrap transition sm:inline-flex ${
            directorState.autoCycle
              ? 'border-[#34d399]/75 bg-[#0d3527] text-[#a7f3d0] hover:bg-[#134634]'
              : 'border-[#b58931]/40 bg-[#082017] text-[#c7bda9] hover:border-[#d8b263] hover:text-[#f7f3eb]'
          }`}
        >
          <ResetIcon className="h-3 w-3 shrink-0" />
          <span>{language === 'vi' ? 'T\u1ef1 \u0110\u1ed9ng' : 'Auto'}</span>
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              directorState.autoCycle ? 'bg-[#34d399]' : 'bg-[#6f6559]'
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* MOBILE INSTRUMENT DOCK (< 640px — keeps 3D watch 100% unobstructed at 390x844) */}
      {!isDesktop && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-testid="guided-tour-mobile-btn"
            aria-pressed={tourActive}
            onClick={handleToggleGuidedTour}
            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-[2px] border px-3 py-2 font-mono-tech text-[10px] font-bold tracking-wider uppercase transition ${
              tourActive
                ? 'border-[#f0cc7e] bg-[#b58931] text-[#061811]'
                : 'border-[#b58931]/65 bg-[#0a261b]/94 text-[#ebd39c]'
            }`}
          >
            <CinemaTourIcon className="h-3.5 w-3.5 shrink-0" />
            <span>
              {tourActive
                ? `Tour ${activeTourStop.stepNumber}/${HOROLOGY_TOUR_STOPS.length} · ${getHorologyTourStopShortLabel(activeTourStop, language)}`
                : language === 'vi'
                  ? 'Tour Camera 4 \u0110i\u1ec3m Geneva'
                  : 'Tour · 4-Stop Guided Horology'}
            </span>
          </button>

          {tourActive && (
            <div
              data-testid="horology-tour-ribbon-mobile"
              className="rounded-[2px] border border-[#d8b263]/65 bg-[#061811]/95 p-2"
            >
              <p className="font-serif-luxury text-sm font-semibold text-[#fffdf9]">
                {getHorologyTourStopLabel(activeTourStop, language)}
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                {HOROLOGY_TOUR_STOPS.map((stop) => {
                  const isCurrent = stop.index === tourStopIndex;
                  return (
                    <button
                      key={stop.id}
                      type="button"
                      onClick={() => handleSelectTourStop(stop.index)}
                      className={`rounded-[2px] border px-2 py-1 font-mono-tech text-[9px] font-semibold transition ${
                        isCurrent
                          ? 'border-[#f0cc7e] bg-[#b58931] text-[#061811]'
                          : 'border-[#b58931]/40 bg-[#0b251b] text-[#dfd7c8]'
                      }`}
                    >
                      {getHorologyTourStopShortLabel(stop, language)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="daylight-salon-btn"
              onClick={onToggleDaylightSalon}
              className={`inline-flex items-center justify-center gap-1 rounded-[2px] border px-2 py-2 font-mono-tech text-[9.5px] font-semibold tracking-wider uppercase transition ${
                daylightSalon
                  ? 'border-[#e8c97e] bg-[#f4ecdc] text-[#171513]'
                  : 'border-[#b58931]/50 bg-[#061811]/92 text-[#f2eadb]'
              }`}
            >
              <SunIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{language === 'vi' ? 'Salon Ngày' : 'Daylight'}</span>
            </button>

            <button
              type="button"
              data-testid="lume-night-btn"
              onClick={onToggleLume}
              className={`inline-flex items-center justify-center gap-1 rounded-[2px] border px-2 py-2 font-mono-tech text-[9.5px] font-semibold tracking-wider uppercase transition ${
                lumeNight
                  ? 'border-[#22d3ee] bg-[#0e7490] text-[#ecfeff]'
                  : 'border-[#b58931]/50 bg-[#061811]/92 text-[#e8e1d3]'
              }`}
            >
              <MoonIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{language === 'vi' ? 'Dạ Quang' : 'Lume Night'}</span>
            </button>

            <button
              type="button"
              data-testid="loupe-toggle-btn"
              onClick={() => setLoupeActive((prev) => !prev)}
              className={`inline-flex items-center justify-center gap-1 rounded-[2px] border px-2 py-2 font-mono-tech text-[9.5px] font-bold tracking-wider uppercase transition ${
                loupeActive
                  ? 'border-[#e8c97e] bg-[#b58931] text-[#061811]'
                  : 'border-[#b58931]/50 bg-[#061811]/92 text-[#f2eadb]'
              }`}
            >
              <LoupeIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Loupe 10&times;</span>
            </button>

            <button
              type="button"
              data-testid="magnet-lab-toggle-btn"
              onClick={onToggleMagnetLab}
              className={`inline-flex items-center justify-center gap-1 rounded-[2px] border px-2 py-2 font-mono-tech text-[9.5px] font-bold tracking-wider uppercase transition ${
                magnetLabActive
                  ? benchTelemetry.isMagnetized
                    ? 'border-[#fb7185] bg-[#9f1239] text-white'
                    : 'border-[#22d3ee] bg-[#0e7490] text-[#ecfeff]'
                  : 'border-[#b58931]/50 bg-[#061811]/92 text-[#f2eadb]'
              }`}
            >
              <MagnetIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{language === 'vi' ? 'Lab Từ Trường' : 'Magnet Lab'}</span>
            </button>
          </div>

          {magnetLabActive && (
            <Suspense fallback={null}>
              <MiniWitschiOscilloscope
                telemetry={benchTelemetry}
                magnetDistanceCm={magnetDistanceCm}
                hairspringMaterial={hairspringMaterial}
                onChangeDistanceCm={setMagnetDistanceCm}
                onChangeHairspringMaterial={setHairspringMaterial}
                language={language}
                compact
              />
            </Suspense>
          )}
          {renderChronoPlaque(true)}
          {renderExplodedPlaque(true)}
        </div>
      )}
    </div>
  );
});

export default WatchmakerStageWorkbench;
