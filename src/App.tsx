import {
  Suspense,
  lazy,
  memo,
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CrestIcon,
  DocumentIcon,
  LayersIcon,
  MoonIcon,
  QrIcon,
  SoundOffIcon,
  SoundOnIcon,
  SunIcon,
  VaultIcon,
} from './components/Icons';
import {
  CALIBRES,
  CASE_METALS,
  DEFAULT_WATCH_CONFIG,
  DIAL_FINISHES,
  STRAP_OPTIONS,
  getCalibreById,
} from './data/horologyCatalog';
import { I18N } from './data/i18n';
import {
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
} from './engines/boutiqueEngine';
import { escapementSynth } from './engines/escapementSynth';
import {
  computeCoscAudit,
  recordChronographLap,
  windMainspring,
} from './engines/horologyEngine';
import {
  CALIBRE_ANATOMY_LAYERS,
  getCalibreAnatomyLayer,
  resolveLayerFromExplode,
} from './data/calibreAnatomy';
import type { FlybackChronoStatus } from './engines/watchmakerBenchEngine';
import type {
  CameraPresetId,
  ChronographLap,
  Currency,
  Language,
  ThemeMode,
  ThermalChamberC,
  TimeWarpSpeed,
  VaultBuild,
  WatchConfiguration,
} from './types/horology';
import { downloadTextFile } from './utils/fileExport';
import { resolveStudioShortcutAction } from './utils/studioMotion';

// Code-split persistent 3D Master Watchmaker Stage + ONE consolidated below-fold WorkbenchDeep chunk + on-demand modals
import { WatchmakerStageWorkbench } from './scene/WatchmakerStageWorkbench';
import type { WorkbenchLabTabId } from './components/WorkbenchDeep';
const WorkbenchDeep = lazy(() => import('./components/WorkbenchDeep'));
const CertificateModal = lazy(() => import('./components/CertificateModal'));
const CheckoutModal = lazy(() => import('./components/CheckoutModal'));
const ProjectDocsDrawer = lazy(() => import('./components/ProjectDocsDrawer'));

interface EngravingPlateControlProps {
  engraving: string;
  serialNumber: string;
  label: string;
  inspectLabel: string;
  placeholder: string;
  serialLabel: string;
  regenerateLabel: string;
  onInspectCaseback: () => void;
  onCommitEngraving: (sanitized: string) => void;
  onImmediateEngravingChange: (sanitized: string) => void;
  onRegenerateSerial: () => void;
}

const EngravingPlateControl = memo(function EngravingPlateControl({
  engraving,
  serialNumber,
  label,
  inspectLabel,
  placeholder,
  serialLabel,
  regenerateLabel,
  onInspectCaseback,
  onCommitEngraving,
  onImmediateEngravingChange,
  onRegenerateSerial,
}: EngravingPlateControlProps) {
  const [draft, setDraft] = useState(engraving);
  const deferredDraft = useDeferredValue(draft);

  useEffect(() => {
    setDraft(engraving);
  }, [engraving]);

  useEffect(() => {
    if (deferredDraft !== engraving) {
      startTransition(() => {
        onCommitEngraving(deferredDraft);
      });
    }
  }, [deferredDraft, engraving, onCommitEngraving]);

  return (
    <div className="rounded-[2px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="engraving-input"
          className="font-mono-tech text-[9px] font-semibold tracking-[0.14em] uppercase text-[var(--muted)]"
        >
          {label}
        </label>
        <button
          type="button"
          onClick={onInspectCaseback}
          className="font-mono-tech text-[9.5px] font-semibold text-[var(--gold-text)] hover:underline"
        >
          {inspectLabel} &rarr;
        </button>
      </div>
      <input
        id="engraving-input"
        data-testid="engraving-input"
        type="text"
        maxLength={ENGRAVING_MAX_LEN}
        value={draft}
        placeholder={placeholder}
        onChange={(e) => {
          const clean = sanitizeEngraving(e.target.value);
          setDraft(clean);
          onImmediateEngravingChange(clean);
        }}
        className="mt-1 w-full rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 font-mono-tech text-xs font-semibold tracking-wider text-[var(--ink)] uppercase outline-none focus:border-[var(--gold)]"
      />
      <div className="mt-1.5 flex items-center justify-between gap-2 font-mono-tech text-[9.5px] text-[var(--muted)]">
        <span>
          {serialLabel}: <strong className="text-[var(--ink)]">{serialNumber}</strong>
        </span>
        <button
          type="button"
          onClick={onRegenerateSerial}
          className="font-semibold text-[var(--gold-text)] hover:underline"
        >
          {regenerateLabel}
        </button>
      </div>
    </div>
  );
});

const CAMERA_ORDER: CameraPresetId[] = [
  'hero',
  'tourbillon',
  'crown',
  'caseback',
  'exploded',
  'lume',
  'flatlay',
];

export function App() {
  const [language, setLanguage] = useState<Language>('en');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [currency, setCurrency] = useState<Currency>('VND');
  const [config, setConfig] = useState<WatchConfiguration>(DEFAULT_WATCH_CONFIG);

  // Persistent Single-Canvas 3D Stage & Mechanical Simulation State
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hero');
  const [explodeProgress, setExplodeProgress] = useState(0);
  const [selectedAnatomyLayer, setSelectedAnatomyLayer] = useState<number>(3);
  const [lumeNight, setLumeNight] = useState(false);
  const [daylightSalon, setDaylightSalon] = useState(false);
  const [magnetLabActive, setMagnetLabActive] = useState(false);
  const [timeWarp, setTimeWarp] = useState<TimeWarpSpeed>(1);
  const [soundActive, setSoundActive] = useState(false);

  // Horology Physics & COSC State
  const [powerReserveHours, setPowerReserveHours] = useState(64.0);
  const [temperatureC, setTemperatureC] = useState<ThermalChamberC>(23);
  const [windPulseCount, setWindPulseCount] = useState(0);

  // Flyback Chronograph Stopwatch State (IDLE / RUNNING / STOPPED)
  const [chronoStatus, setChronoStatus] = useState<FlybackChronoStatus>('IDLE');
  const chronoRunning = chronoStatus === 'RUNNING';
  const [chronoElapsedMs, setChronoElapsedMs] = useState(0);
  const [laps, setLaps] = useState<ChronographLap[]>([]);
  const [pusherTopPulse, setPusherTopPulse] = useState(0);
  const [pusherBottomPulse, setPusherBottomPulse] = useState(0);
  const chronoAnchorRef = useRef<number | null>(null);
  const chronoBaseMsRef = useRef<number>(0);

  // Boutique Collector Vault & Modals
  const [vault, setVault] = useState<VaultBuild[]>(() => loadCollectorVault());
  const [vaultSavedToast, setVaultSavedToast] = useState(false);
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [docsModalOpen, setDocsModalOpen] = useState(false);
  const [movementPaused, setMovementPaused] = useState(false);
  const [resetCameraSeq, setResetCameraSeq] = useState(0);
  const [manualCameraSeq, setManualCameraSeq] = useState(0);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [deepWorkbenchMounted, setDeepWorkbenchMounted] = useState(false);
  const [activeLabTab, setActiveLabTab] = useState<WorkbenchLabTabId>('timegrapher');
  const latestEngravingRef = useRef<string>(DEFAULT_WATCH_CONFIG.engraving);
  latestEngravingRef.current = config.engraving;

  // Defer non-urgent 3D PBR/caseback/COSC updates so configurator clicks never drop a frame
  const deferredConfig = useDeferredValue(config);

  const copy = I18N[language];
  const activeCalibre = getCalibreById(config.calibreId);
  const pricing = useMemo(() => computeWatchPricing(config), [config]);
  const coscReport = useMemo(
    () => computeCoscAudit(deferredConfig.calibreId, powerReserveHours, temperatureC),
    [deferredConfig.calibreId, powerReserveHours, temperatureC],
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.lang = language;
  }, [theme, language]);

  useEffect(() => {
    escapementSynth.setFrequencyHz(activeCalibre.frequencyHz);
    escapementSynth.setBeatErrorMs(coscReport.beatErrorMs);
  }, [activeCalibre.frequencyHz, coscReport.beatErrorMs]);

  useEffect(() => {
    const unsubscribe = escapementSynth.subscribe((running) => {
      setSoundActive(running);
    });
    return () => {
      unsubscribe();
      escapementSynth.dispose();
    };
  }, []);

  useEffect(() => {
    setPowerReserveHours((prev) => Math.min(prev, activeCalibre.powerReserveHours));
  }, [activeCalibre.powerReserveHours]);

  // Chronograph ticker (only active when user explicitly clicks Start; 0 rAF setState when IDLE)
  useEffect(() => {
    if (!chronoRunning) {
      chronoAnchorRef.current = null;
      return;
    }
    chronoAnchorRef.current = performance.now();
    let raf = 0;
    let isDisposed = false;
    let lastCommit = 0;

    const tick = (now: number) => {
      raf = 0;
      if (isDisposed || document.hidden) return;
      if (chronoAnchorRef.current !== null && now - lastCommit >= 66) {
        lastCommit = now;
        setChronoElapsedMs(chronoBaseMsRef.current + (now - chronoAnchorRef.current));
      }
      raf = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (isDisposed) return;
      if (document.hidden) {
        if (raf !== 0) {
          window.cancelAnimationFrame(raf);
          raf = 0;
        }
      } else if (raf === 0) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    if (!document.hidden) {
      raf = window.requestAnimationFrame(tick);
    }
    return () => {
      isDisposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (raf !== 0) {
        window.cancelAnimationFrame(raf);
      }
    };
  }, [chronoRunning]);

  useEffect(() => {
    const anyModalOpen = certModalOpen || checkoutModalOpen || docsModalOpen;
    if (anyModalOpen) {
      escapementSynth.silenceForOverlay();
    }
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: anyModalOpen } }),
    );
  }, [certModalOpen, checkoutModalOpen, docsModalOpen]);

  // Wave 19A Anti-Lag: strictly defer WorkbenchDeep until user scrolls/wheels (0 unsolicited T=0/idle lab downloads!)
  useEffect(() => {
    if (deepWorkbenchMounted) return;
    let settleTimer = 0;
    let shouldMountAfterSettle = false;
    const bumpSettleTimer = () => {
      if (!shouldMountAfterSettle) return;
      if (settleTimer) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        settleTimer = 0;
        startTransition(() => setDeepWorkbenchMounted(true));
      }, 280);
    };
    const onScroll = () => {
      if (window.scrollY > 24) {
        shouldMountAfterSettle = true;
      }
      bumpSettleTimer();
    };
    const onWheel = () => {
      if (window.scrollY > 8) {
        shouldMountAfterSettle = true;
      }
      bumpSettleTimer();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      if (settleTimer) window.clearTimeout(settleTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onWheel);
    };
  }, [deepWorkbenchMounted]);

  const scrollToSection = useCallback((sectionId: string) => {
    if (sectionId !== 'atelier-stage') {
      const tabMap: Record<string, WorkbenchLabTabId> = {
        'timegrapher-bench': 'timegrapher',
        'chronometer-lab': 'chronometer',
        'isochronism-lab': 'isochronism',
        'auction-provenance': 'provenance',
        specifications: 'specifications',
        'collector-vault': 'specifications',
      };
      const nextTab = tabMap[sectionId];
      if (nextTab) {
        startTransition(() => {
          setActiveLabTab(nextTab);
          setDeepWorkbenchMounted(true);
        });
      } else {
        startTransition(() => setDeepWorkbenchMounted(true));
      }
    }
    window.setTimeout(() => {
      const el =
        document.getElementById(sectionId) ??
        (sectionId !== 'atelier-stage' ? document.getElementById('workbench-deep-anchor') : null);
      if (el) {
        el.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
    }, 60);
  }, []);

  // Camera Preset Selection (smartly syncs Exploded, Lume Night, Daylight & Magnet Lab inside ONE persistent canvas)
  const handleSelectCamera = useCallback((preset: CameraPresetId) => {
    setManualCameraSeq((seq) => seq + 1);
    setCameraPreset(preset);
    setMagnetLabActive(false);
    if (preset === 'exploded') {
      setLumeNight(false);
      setExplodeProgress((prev) => (prev < 0.35 ? 0.88 : prev));
    } else if (preset === 'lume') {
      setDaylightSalon(false);
      setExplodeProgress(0);
      setLumeNight(true);
    } else {
      setExplodeProgress(0);
      setLumeNight(false);
    }
  }, []);

  const handleStartGuidedTour = useCallback(() => {
    startTransition(() => {
      setMagnetLabActive(false);
      setLumeNight(false);
      setExplodeProgress(0);
      setCameraPreset('hero');
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (docsModalOpen) {
          setDocsModalOpen(false);
          return;
        }
        if (certModalOpen) {
          setCertModalOpen(false);
          return;
        }
        if (checkoutModalOpen) {
          setCheckoutModalOpen(false);
          return;
        }
      }

      const action = resolveStudioShortcutAction(event, {
        viewCount: CAMERA_ORDER.length,
        shortcutsOpen,
      });
      if (!action) return;

      if (action.type === 'select-view') {
        const nextCam = CAMERA_ORDER[action.index];
        if (nextCam) handleSelectCamera(nextCam);
      } else if (action.type === 'toggle-play') {
        event.preventDefault();
        setMovementPaused((prev) => !prev);
      } else if (action.type === 'reset-view') {
        setCameraPreset('hero');
        setExplodeProgress(0);
        setLumeNight(false);
        setDaylightSalon(false);
        setMagnetLabActive(false);
        setResetCameraSeq((prev) => prev + 1);
      } else if (action.type === 'toggle-lang') {
        setLanguage((prev) => (prev === 'en' ? 'vi' : 'en'));
      } else if (action.type === 'toggle-shortcuts') {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (action.type === 'close-shortcuts') {
        setShortcutsOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [certModalOpen, checkoutModalOpen, docsModalOpen, handleSelectCamera, shortcutsOpen]);

  const handleExplodeChange = useCallback(
    (val: number) => {
      setExplodeProgress(val);
      if (val >= 0.05) {
        setLumeNight(false);
        setMagnetLabActive(false);
      }
      if (val >= 0.15) {
        setSelectedAnatomyLayer(resolveLayerFromExplode(val).layerNumber);
      }
      if (val >= 0.2 && cameraPreset !== 'exploded') {
        setCameraPreset('exploded');
      } else if (val === 0 && cameraPreset === 'exploded') {
        setCameraPreset('hero');
      }
    },
    [cameraPreset],
  );

  const handleSelectAnatomyLayer = (layerNumber: number) => {
    const layer = getCalibreAnatomyLayer(layerNumber);
    startTransition(() => {
      setSelectedAnatomyLayer(layer.layerNumber);
      setLumeNight(false);
      setMagnetLabActive(false);
      setExplodeProgress(layer.explodeTarget);
      setCameraPreset('exploded');
    });
  };

  const handleTimegrapherBeatError = useCallback((ms: number) => {
    escapementSynth.setBeatErrorMs(ms);
  }, []);

  const activeAnatomyLayer = useMemo(
    () => getCalibreAnatomyLayer(selectedAnatomyLayer),
    [selectedAnatomyLayer],
  );

  const handleToggleLume = useCallback(() => {
    setLumeNight((prev) => {
      const next = !prev;
      if (next) {
        setDaylightSalon(false);
        setMagnetLabActive(false);
        setExplodeProgress(0);
        setCameraPreset('lume');
      } else if (cameraPreset === 'lume') {
        setCameraPreset('hero');
      }
      return next;
    });
  }, [cameraPreset]);

  const handleToggleDaylightSalon = useCallback(() => {
    setDaylightSalon((prev) => {
      const next = !prev;
      if (next) {
        setLumeNight(false);
        setMagnetLabActive(false);
        if (cameraPreset === 'lume') {
          setCameraPreset('hero');
        }
      }
      return next;
    });
  }, [cameraPreset]);

  const handleToggleMagnetLab = useCallback(() => {
    setMagnetLabActive((prev) => {
      const next = !prev;
      if (next) {
        setLumeNight(false);
        setExplodeProgress(0);
        if (cameraPreset === 'exploded' || cameraPreset === 'lume' || cameraPreset === 'caseback') {
          setCameraPreset('hero');
        }
      }
      return next;
    });
  }, [cameraPreset]);

  const handleToggleSound = () => {
    void escapementSynth.toggleFromGesture().then((running) => {
      setSoundActive(running);
    });
  };

  const handleCommitEngraving = useCallback((sanitized: string) => {
    setConfig((prev) => (prev.engraving === sanitized ? prev : { ...prev, engraving: sanitized }));
  }, []);

  const handleImmediateEngravingChange = useCallback((sanitized: string) => {
    latestEngravingRef.current = sanitized;
  }, []);

  const handleInspectCaseback = useCallback(() => {
    handleSelectCamera('caseback');
  }, [handleSelectCamera]);

  const handleRegenerateSerial = useCallback(() => {
    startTransition(() => {
      setConfig((prev) => ({
        ...prev,
        serialNumber: generateSerialNumber(),
      }));
    });
  }, []);

  const handleSelectCalibre = useCallback((id: WatchConfiguration['calibreId']) => {
    startTransition(() => {
      setConfig((prev) => (prev.calibreId === id ? prev : { ...prev, calibreId: id }));
    });
  }, []);

  const handleSelectCaseMetal = useCallback((id: WatchConfiguration['caseMetalId']) => {
    startTransition(() => {
      setConfig((prev) => (prev.caseMetalId === id ? prev : { ...prev, caseMetalId: id }));
    });
  }, []);

  const handleSelectDialFinish = useCallback((id: WatchConfiguration['dialFinishId']) => {
    startTransition(() => {
      setConfig((prev) => (prev.dialFinishId === id ? prev : { ...prev, dialFinishId: id }));
    });
  }, []);

  const handleSelectStrap = useCallback((id: WatchConfiguration['strapId']) => {
    startTransition(() => {
      setConfig((prev) => (prev.strapId === id ? prev : { ...prev, strapId: id }));
    });
  }, []);

  const handleLoadVaultBuild = useCallback((loaded: WatchConfiguration) => {
    latestEngravingRef.current = loaded.engraving;
    startTransition(() => {
      setConfig(loaded);
    });
  }, []);

  const handleWindCrown = useCallback(() => {
    setPowerReserveHours((prev) => windMainspring(config.calibreId, prev, 12));
    setWindPulseCount((c) => c + 1);
    escapementSynth.playCrownClick();
  }, [config.calibreId]);

  const handleCrownWindTurns = useCallback(
    (turns = 1) => {
      const addHours = Math.max(0.5, turns) * 3.5;
      setPowerReserveHours((prev) => windMainspring(config.calibreId, prev, addHours));
      setWindPulseCount((c) => c + 1);
      escapementSynth.playCrownClick();
    },
    [config.calibreId],
  );

  const handleChronoToggle = useCallback(() => {
    setPusherTopPulse((c) => c + 1);
    escapementSynth.playPusherClick();
    setChronoStatus((prev) => {
      if (prev === 'RUNNING') {
        const captured =
          chronoAnchorRef.current !== null
            ? chronoBaseMsRef.current + (performance.now() - chronoAnchorRef.current)
            : chronoBaseMsRef.current;
        chronoBaseMsRef.current = captured;
        chronoAnchorRef.current = null;
        setChronoElapsedMs(captured);
        return 'STOPPED';
      }
      return 'RUNNING';
    });
  }, []);

  const handleChronoLap = useCallback(() => {
    setPusherBottomPulse((c) => c + 1);
    escapementSynth.playPusherClick();
    const current =
      chronoStatus === 'RUNNING' && chronoAnchorRef.current !== null
        ? chronoBaseMsRef.current + (performance.now() - chronoAnchorRef.current)
        : chronoBaseMsRef.current;
    if (current > 0 || chronoStatus === 'RUNNING') {
      setLaps((prev) => recordChronographLap(prev, Math.max(10, current)));
    }
  }, [chronoStatus]);

  const handleChronoFlybackReset = useCallback(() => {
    setPusherBottomPulse((c) => c + 1);
    escapementSynth.playPusherClick();
    setChronoStatus((prev) => {
      if (prev === 'RUNNING') {
        const current =
          chronoAnchorRef.current !== null
            ? chronoBaseMsRef.current + (performance.now() - chronoAnchorRef.current)
            : chronoBaseMsRef.current;
        if (current >= 50) {
          setLaps((prevLaps) => recordChronographLap(prevLaps, Math.round(current)));
        }
        chronoBaseMsRef.current = 0;
        chronoAnchorRef.current = performance.now();
        setChronoElapsedMs(0);
        return 'RUNNING';
      }
      chronoBaseMsRef.current = 0;
      chronoAnchorRef.current = null;
      setChronoElapsedMs(0);
      setLaps([]);
      return 'IDLE';
    });
  }, []);

  const handleSaveToVault = () => {
    const effectiveConfig =
      latestEngravingRef.current !== config.engraving
        ? { ...config, engraving: latestEngravingRef.current }
        : config;
    const entry = createVaultBuild(effectiveConfig, coscReport);
    setVault((prev) => {
      const next = [entry, ...prev].slice(0, 20);
      persistCollectorVault(next);
      return next;
    });
    setVaultSavedToast(true);
    window.setTimeout(() => setVaultSavedToast(false), 2200);
  };

  const handleDeleteVaultBuild = useCallback((id: string) => {
    setVault((prev) => {
      const next = prev.filter((item) => item.id !== id);
      persistCollectorVault(next);
      return next;
    });
  }, []);

  const handleExportJson = useCallback(() => {
    const effectiveConfig =
      latestEngravingRef.current !== config.engraving
        ? { ...config, engraving: latestEngravingRef.current }
        : config;
    const content = serializeDossierJsonBom(effectiveConfig, coscReport);
    downloadTextFile(`${effectiveConfig.serialNumber}_dossier.json`, content, 'application/json');
  }, [config, coscReport]);

  const handleExportCsv = useCallback(() => {
    const effectiveConfig =
      latestEngravingRef.current !== config.engraving
        ? { ...config, engraving: latestEngravingRef.current }
        : config;
    const content = serializeDossierCsvBom(effectiveConfig, coscReport);
    downloadTextFile(`${effectiveConfig.serialNumber}_cosc_audit.csv`, content, 'text/csv');
  }, [config, coscReport]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      {/* Single Consolidated <=50px Geneva Haute Horlogerie Masthead (Zero, Rule 11) */}
      <header
        data-testid="maison-masthead"
        className="no-print sticky top-0 z-40 flex h-[46px] items-center border-b border-[#b58931]/60 bg-[var(--surface)]"
      >
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-4">
          {/* Left: Geneva Maison Crest, Wordmark & Active Reference */}
          <div className="flex min-w-0 items-center gap-2.5">
            <a
              href="#atelier-stage"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('atelier-stage');
              }}
              className="flex shrink-0 items-center gap-2"
            >
              <CrestIcon className="h-5 w-5 shrink-0 text-[var(--gold)]" />
              <div className="flex items-baseline gap-1.5">
                <span className="font-serif-luxury text-lg font-semibold leading-none tracking-[0.22em] text-[var(--ink)] sm:text-[20px]">
                  {copy.brandName}
                </span>
                <span className="hidden font-mono-tech text-[8.5px] font-semibold tracking-[0.2em] text-[var(--gold-text)] md:inline">
                  GEN&Egrave;VE
                </span>
              </div>
            </a>

            <span
              aria-hidden="true"
              className="hidden h-4 w-px bg-[var(--border-strong)] lg:inline-block"
            />
            <span className="hidden font-mono-tech text-[9.5px] tracking-[0.14em] text-[var(--muted)] 2xl:inline">
              REF. {activeCalibre.code} / <strong className="text-[var(--ink)]">{config.serialNumber}</strong>
            </span>
          </div>

          {/* Center: Compact Maison Salon Section Anchors */}
          <nav
            aria-label="Primary Maison Navigation"
            className="hidden items-center gap-x-3.5 text-[9.5px] font-semibold tracking-[0.15em] uppercase text-[var(--ink-secondary)] xl:flex"
          >
            <a
              href="#atelier-stage"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('atelier-stage');
              }}
              className="whitespace-nowrap transition hover:text-[var(--gold-text)]"
            >
              {copy.navAtelier}
            </a>
            <a
              href="#timegrapher-bench"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('timegrapher-bench');
              }}
              className="whitespace-nowrap transition hover:text-[var(--gold-text)]"
            >
              {copy.navTimegrapher}
            </a>
            <a
              href="#chronometer-lab"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('chronometer-lab');
              }}
              className="whitespace-nowrap transition hover:text-[var(--gold-text)]"
            >
              {copy.navChronometer}
            </a>
            <a
              href="#isochronism-lab"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('isochronism-lab');
              }}
              className="whitespace-nowrap transition hover:text-[var(--gold-text)]"
            >
              {copy.navIsochronism}
            </a>
            <a
              href="#auction-provenance"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('auction-provenance');
              }}
              className="whitespace-nowrap transition hover:text-[var(--gold-text)]"
            >
              {copy.navProvenance}
            </a>
            <a
              href="#specifications"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('specifications');
              }}
              className="whitespace-nowrap transition hover:text-[var(--gold-text)]"
            >
              {copy.navSpecs}
            </a>
            <a
              href="#collector-vault"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('collector-vault');
              }}
              className="whitespace-nowrap transition hover:text-[var(--gold-text)]"
            >
              {copy.navVault} ({vault.length})
            </a>
          </nav>

          {/* Right: Pooled 4Hz Escapement Foley, Currency, Locale, Shortcuts, Theme & VietQR */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-testid="sound-toggle-btn"
              aria-pressed={soundActive}
              onClick={handleToggleSound}
              title={
                language === 'vi'
                  ? 'B\u1eadt/T\u1eaft \u00e2m thanh b\u1ed9 tho\u00e1t tourbillon c\u01a1 h\u1ecdc 4Hz'
                  : 'Toggle 4Hz mechanical tourbillon escapement tick-tock audio'
              }
              className={`inline-flex h-[30px] items-center gap-1.5 rounded-[2px] border px-2 font-mono-tech text-[10px] font-medium tracking-wider transition sm:px-2.5 cursor-pointer ${
                soundActive
                  ? 'border-[#b58931] bg-[#0d2b20] text-[#ebd39c]'
                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)] hover:text-[var(--ink)]'
              }`}
            >
              {soundActive ? (
                <SoundOnIcon className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <SoundOffIcon className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline whitespace-nowrap">
                {soundActive ? copy.soundOn : copy.soundOff}
              </span>
            </button>

            <button
              type="button"
              data-testid="currency-toggle-btn"
              onClick={() => setCurrency((c) => (c === 'VND' ? 'USD' : 'VND'))}
              className="inline-flex h-[30px] items-center rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-2 font-mono-tech text-[10px] font-semibold tracking-wider text-[var(--ink-secondary)] transition hover:border-[var(--gold)] hover:text-[var(--ink)]"
            >
              {currency}
            </button>

            <button
              type="button"
              data-testid="lang-toggle-btn"
              onClick={() => setLanguage((l) => (l === 'en' ? 'vi' : 'en'))}
              className="inline-flex h-[30px] items-center rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-2 font-mono-tech text-[10px] font-semibold tracking-wider text-[var(--ink-secondary)] transition hover:border-[var(--gold)] hover:text-[var(--ink)]"
            >
              {language.toUpperCase()}
            </button>

            <button
              type="button"
              data-testid="project-docs-launcher"
              aria-haspopup="dialog"
              aria-expanded={docsModalOpen}
              onPointerEnter={() => {
                void import('./components/ProjectDocsDrawer').catch(() => {});
              }}
              onFocus={() => {
                void import('./components/ProjectDocsDrawer').catch(() => {});
              }}
              onClick={() => setDocsModalOpen(true)}
              title={
                language === 'vi'
                  ? 'Tài Liệu Kỹ Thuật Dự Án (4 Hồ Sơ)'
                  : 'Project Engineering Dossier (4 Docs)'
              }
              className={`inline-flex h-[30px] items-center gap-1.5 rounded-[2px] border px-2 font-mono-tech text-[10px] font-semibold tracking-wider transition sm:px-2.5 cursor-pointer ${
                docsModalOpen
                  ? 'border-[#b58931] bg-[#0d2b20] text-[#ebd39c]'
                  : 'border-[var(--gold)]/75 bg-[var(--gold-soft)] text-[var(--gold-text)] hover:border-[var(--gold)] hover:bg-[#0d2b20] hover:text-[#f7f3eb]'
              }`}
            >
              <DocumentIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">
                {language === 'vi' ? 'Tài Liệu' : 'Docs & Tech'}
              </span>
            </button>

            <button
              type="button"
              data-testid="btn-shortcuts-toggle"
              aria-expanded={shortcutsOpen}
              aria-label={
                language === 'vi'
                  ? 'Ph\u00edm t\u1eaft Atelier (?)'
                  : 'Atelier keyboard shortcuts (?)'
              }
              title={language === 'vi' ? 'Ph\u00edm t\u1eaft (?)' : 'Shortcuts (?)'}
              onClick={() => setShortcutsOpen((prev) => !prev)}
              className={`hidden h-[30px] w-[28px] items-center justify-center rounded-[2px] border font-mono-tech text-[11px] font-semibold transition sm:inline-flex cursor-pointer ${
                shortcutsOpen
                  ? 'border-[#b58931] bg-[#0d2b20] text-[#ebd39c]'
                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)] hover:text-[var(--ink)]'
              }`}
            >
              ?
            </button>

            <button
              type="button"
              data-testid="theme-toggle-btn"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Switch Ivory or Nocturne Salon Palette"
              className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[2px] border border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] transition hover:border-[var(--gold)] hover:text-[var(--gold-text)]"
            >
              {theme === 'dark' ? (
                <SunIcon className="h-3.5 w-3.5" />
              ) : (
                <MoonIcon className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              data-testid="header-acquire-btn"
              onClick={() => setCheckoutModalOpen(true)}
              className="inline-flex h-[30px] items-center gap-1.5 rounded-[2px] border border-[#b58931] bg-[#0d2b20] px-2.5 font-mono-tech text-[10px] font-semibold tracking-wider text-[#f7f3eb] transition hover:bg-[#143d2e] sm:px-3"
            >
              <QrIcon className="h-3.5 w-3.5 shrink-0 text-[#d8b263]" />
              <span className="hidden md:inline whitespace-nowrap">{copy.acquireCta}</span>
              <span className="md:hidden">QR</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Boutique Salon Content */}
      <main className="no-print">
        {/* HERO SECTION: >=68% WIDTH GENEVA WALNUT & RACING-EMERALD CALFSKIN BENCH STAGE + BESPOKE FOLIO */}
        <section
          id="atelier-stage"
          className="atelier-linen relative scroll-mt-14 py-2.5 lg:py-3"
        >
          <div className="mx-auto max-w-[1440px] px-3 sm:px-4">
            <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1fr)_384px] lg:items-start">
              {/* LEFT PRIMARY STAGE COLUMN (>=68% viewport width at 1440x900) */}
              <div className="flex min-w-0 flex-col gap-2.5">
                <div className="vitrine-pedestal relative rounded-[3px] border border-[#b58931]/65 p-2">
                  {/* Architectural 18K Champagne Gold Corner Ticks */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1 left-1 z-20 h-3.5 w-3.5 border-t-2 border-l-2 border-[#d8b263]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1 right-1 z-20 h-3.5 w-3.5 border-t-2 border-r-2 border-[#d8b263]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1 left-1 z-20 h-3.5 w-3.5 border-b-2 border-l-2 border-[#d8b263]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-1 bottom-1 z-20 h-3.5 w-3.5 border-r-2 border-b-2 border-[#d8b263]"
                  />

                  <Suspense
                    fallback={
                      <div className="vitrine-stage flex h-[396px] w-full flex-col items-center justify-center gap-3 rounded-[2px] border border-[#b58931]/35 text-[#d8b263] sm:h-[560px] lg:h-[604px]">
                        <CrestIcon className="h-9 w-9 animate-pulse" />
                        <span className="font-mono-tech text-[10px] tracking-[0.24em] uppercase text-[#cfc6b4]">
                          CALIBRATING GENEVA WATCHMAKER WORKBENCH...
                        </span>
                      </div>
                    }
                  >
                    <WatchmakerStageWorkbench
                      config={deferredConfig}
                      cameraPreset={cameraPreset}
                      explodeProgress={explodeProgress}
                      selectedAnatomyLayer={selectedAnatomyLayer}
                      lumeNight={lumeNight}
                      daylightSalon={daylightSalon}
                      magnetLabActive={magnetLabActive}
                      timeWarp={timeWarp}
                      powerReserveHours={powerReserveHours}
                      chronoElapsedMs={chronoElapsedMs}
                      chronoStatus={chronoStatus}
                      windPulseCount={windPulseCount}
                      pusherTopPulseCount={pusherTopPulse}
                      pusherBottomPulseCount={pusherBottomPulse}
                      theme={theme}
                      language={language}
                      copy={copy}
                      movementPaused={movementPaused}
                      resetSignal={resetCameraSeq}
                      manualCameraSeq={manualCameraSeq}
                      onStartGuidedTour={handleStartGuidedTour}
                      onChangeTimeWarp={setTimeWarp}
                      onToggleLume={handleToggleLume}
                      onToggleDaylightSalon={handleToggleDaylightSalon}
                      onToggleMagnetLab={handleToggleMagnetLab}
                      onExplodeChange={handleExplodeChange}
                      onCrownWindTurns={handleCrownWindTurns}
                      onChronoStartStop={handleChronoToggle}
                      onChronoFlybackReset={handleChronoFlybackReset}
                      onChronoSplitLap={handleChronoLap}
                    />
                  </Suspense>
                </div>

                {/* 7 Cinematic Macro Camera Atelier Rail */}
                <div className="flex flex-wrap items-center gap-1.5 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-1.5">
                  {CAMERA_ORDER.map((cam) => {
                    const active = cameraPreset === cam && !magnetLabActive;
                    return (
                      <button
                        key={cam}
                        type="button"
                        data-testid={`cam-${cam}`}
                        onClick={() => handleSelectCamera(cam)}
                        className={`flex-1 basis-[calc(33%-6px)] rounded-[2px] border px-2 py-1.5 font-mono-tech text-[10px] tracking-wide whitespace-nowrap transition sm:basis-auto ${
                          active
                            ? 'border-[#b58931] bg-[#0d2b20] font-semibold text-[#f7f3eb]'
                            : 'border-transparent bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--gold)]/50 hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {copy.cameras[cam]}
                      </button>
                    );
                  })}
                </div>

                {/* Interactive 7-Layer Exploded Calibre Anatomy Strip (Poincon de Geneve) */}
                <div
                  data-testid="calibre-anatomy-inspector"
                  className="maison-folio rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-2.5 sm:p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                    <div className="flex items-center gap-2">
                      <LayersIcon className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]" />
                      <span className="font-mono-tech text-[9.5px] font-semibold tracking-[0.16em] uppercase text-[var(--gold-text)]">
                        {copy.anatomyTitle}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-[10px] font-semibold text-[var(--muted)]">
                        {Math.round(explodeProgress * 100)}%
                      </span>
                      {explodeProgress > 0 && (
                        <button
                          type="button"
                          data-testid="anatomy-collapse-btn"
                          onClick={() => handleExplodeChange(0)}
                          className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg)] px-2 py-0.5 font-mono-tech text-[9.5px] font-semibold text-[var(--ink-secondary)] transition hover:border-[var(--gold)] hover:text-[var(--ink)]"
                        >
                          {copy.anatomyCollapse}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Clickable 7 Calibre Anatomy Plates (Zero truncate clipping) */}
                  <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
                    {CALIBRE_ANATOMY_LAYERS.map((layer) => {
                      const isFocused = selectedAnatomyLayer === layer.layerNumber;
                      return (
                        <button
                          key={layer.layerNumber}
                          type="button"
                          data-testid={`anatomy-layer-${layer.layerNumber}`}
                          onClick={() => handleSelectAnatomyLayer(layer.layerNumber)}
                          className={`rounded-[2px] border px-2 py-1.5 text-left font-mono-tech text-[10px] transition ${
                            isFocused
                              ? 'border-[#b58931] bg-[#0d2b20] font-semibold text-[#f7f3eb]'
                              : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)]/70 hover:text-[var(--ink)]'
                          }`}
                        >
                          <span
                            className={`block text-[8.5px] tracking-widest ${
                              isFocused ? 'text-[#d8b263]' : 'text-[var(--gold-text)]'
                            }`}
                          >
                            {language === 'vi' ? 'L\u1edaP' : 'PLATE'} {layer.code}
                          </span>
                          <span className="mt-0.5 block break-words leading-tight">
                            {(language === 'vi' ? layer.shortLabelVi : layer.shortLabelEn).replace(
                              /^\d{2}\s+/,
                              '',
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Layer Geneva Seal Finish Specification Strip */}
                  <div
                    data-testid="anatomy-spec-card"
                    className="mt-2 grid gap-2 rounded-[2px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5 sm:grid-cols-3"
                  >
                    <div>
                      <span className="block font-mono-tech text-[9px] tracking-[0.14em] uppercase text-[var(--muted)]">
                        {copy.anatomyHallmark}
                      </span>
                      <p className="mt-0.5 text-[11px] font-medium leading-snug text-[var(--ink)]">
                        {language === 'vi'
                          ? activeAnatomyLayer.hallmarkFinishVi
                          : activeAnatomyLayer.hallmarkFinishEn}
                      </p>
                    </div>
                    <div>
                      <span className="block font-mono-tech text-[9px] tracking-[0.14em] uppercase text-[var(--muted)]">
                        {copy.anatomyMetallurgy}
                      </span>
                      <p className="mt-0.5 text-[11px] font-medium leading-snug text-[var(--ink)]">
                        {language === 'vi'
                          ? activeAnatomyLayer.metallurgyVi
                          : activeAnatomyLayer.metallurgyEn}
                      </p>
                    </div>
                    <div className="flex flex-col justify-between sm:items-end sm:text-right">
                      <span className="block font-mono-tech text-[9px] tracking-[0.14em] uppercase text-[var(--muted)]">
                        {copy.anatomyTolerance}
                      </span>
                      <span className="mt-0.5 inline-flex self-start rounded-[2px] border border-[#b58931]/65 bg-[#0d2b20] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#ebd39c] sm:self-end">
                        {activeAnatomyLayer.code}/07 &bull; {activeAnatomyLayer.toleranceSpec}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT BESPOKE GENEVA MAISON COMMISSION FOLIO (384px on desktop) */}
              <aside className="maison-folio flex min-w-0 flex-col justify-between overflow-hidden rounded-[3px] border border-[var(--border)] bg-[var(--surface)]">
                <div>
                  {/* Deep Geneva Racing Emerald Header Plaque */}
                  <div className="border-b-2 border-[#b58931] bg-[#0d2b20] px-4 py-3 text-[#f7f3eb]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono-tech text-[9px] font-semibold tracking-[0.2em] text-[#d8b263] uppercase">
                        {copy.configTitle}
                      </p>
                      <span className="font-mono-tech text-[9px] text-[#c7bda9]">
                        {activeCalibre.code}
                      </span>
                    </div>
                    <h1 className="mt-0.5 font-serif-luxury text-[22px] font-semibold leading-tight tracking-wide text-[#fffdf9] sm:text-[24px]">
                      {activeCalibre.name}
                    </h1>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#d2cab9]">
                      {language === 'vi' ? activeCalibre.subtitleVi : activeCalibre.subtitleEn}
                    </p>

                    <div className="mt-2 flex items-baseline justify-between gap-2 border-t border-[#b58931]/35 pt-2">
                      <span className="font-mono-tech text-[9px] tracking-[0.14em] uppercase text-[#c7bda9]">
                        {copy.priceValuation}
                      </span>
                      <span
                        data-testid="live-price-readout"
                        className="shrink-0 whitespace-nowrap font-mono-tech text-[14.5px] font-bold text-[#e8c97e]"
                      >
                        {formatCurrency(pricing.totalVnd, currency)}
                      </span>
                    </div>
                  </div>

                  {/* Configurator Atelier Specifications (Zero truncate clipping) */}
                  <div className="space-y-2.5 p-3.5">
                    {/* 1. Calibre Selector */}
                    <div>
                      <p className="font-mono-tech text-[9px] font-semibold tracking-[0.16em] uppercase text-[var(--muted)]">
                        {copy.configCalibre}
                      </p>
                      <div className="mt-1 grid grid-cols-3 gap-1.5">
                        {CALIBRES.map((cal) => {
                          const active = config.calibreId === cal.id;
                          return (
                            <button
                              key={cal.id}
                              type="button"
                              onClick={() => handleSelectCalibre(cal.id)}
                              className={`rounded-[2px] border px-2 py-1.5 text-left transition ${
                                active
                                  ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                                  : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <span className="block font-mono-tech text-[9px] font-bold text-[var(--gold-text)]">
                                {cal.code.replace('CAL. ', '')}
                              </span>
                              <span className="block break-words text-[10.5px] font-medium leading-tight text-[var(--ink)]">
                                {cal.id === 't01'
                                  ? 'Tourbillon'
                                  : cal.id === 'rattrapante'
                                    ? 'Rattrapante'
                                    : 'Perpetual'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 2. Case Metal Selector */}
                    <div>
                      <p className="font-mono-tech text-[9px] font-semibold tracking-[0.16em] uppercase text-[var(--muted)]">
                        {copy.configMetal}
                      </p>
                      <div className="mt-1 grid grid-cols-2 gap-1.5">
                        {CASE_METALS.map((m) => {
                          const active = config.caseMetalId === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => handleSelectCaseMetal(m.id)}
                              className={`flex items-center gap-2 rounded-[2px] border px-2 py-1.5 text-left transition ${
                                active
                                  ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                                  : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <span
                                className="h-3 w-3 shrink-0 rounded-full border border-[var(--border-strong)] shadow-inner"
                                style={{ backgroundColor: m.hex }}
                              />
                              <span className="min-w-0 break-words text-[10.5px] font-medium leading-tight text-[var(--ink)]">
                                {language === 'vi' ? m.nameVi : m.nameEn}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3. Skeleton Dial Finish */}
                    <div>
                      <p className="font-mono-tech text-[9px] font-semibold tracking-[0.16em] uppercase text-[var(--muted)]">
                        {copy.configDial}
                      </p>
                      <div className="mt-1 grid grid-cols-2 gap-1.5">
                        {DIAL_FINISHES.map((d) => {
                          const active = config.dialFinishId === d.id;
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => handleSelectDialFinish(d.id)}
                              className={`flex items-center gap-2 rounded-[2px] border px-2 py-1.5 text-left transition ${
                                active
                                  ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                                  : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <span
                                className="h-3 w-3 shrink-0 rounded-full border border-[var(--border-strong)]"
                                style={{ backgroundColor: d.bridgeHex }}
                              />
                              <span className="min-w-0 break-words text-[10.5px] font-medium leading-tight text-[var(--ink)]">
                                {language === 'vi' ? d.nameVi : d.nameEn}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 4. Strap / Bracelet */}
                    <div>
                      <p className="font-mono-tech text-[9px] font-semibold tracking-[0.16em] uppercase text-[var(--muted)]">
                        {copy.configStrap}
                      </p>
                      <div className="mt-1 grid grid-cols-2 gap-1.5">
                        {STRAP_OPTIONS.map((s) => {
                          const active = config.strapId === s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => handleSelectStrap(s.id)}
                              className={`flex items-center gap-2 rounded-[2px] border px-2 py-1.5 text-left transition ${
                                active
                                  ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                                  : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <span
                                className="h-3 w-3 shrink-0 rounded-[1px] border border-[var(--border-strong)]"
                                style={{ backgroundColor: s.hex }}
                              />
                              <span className="min-w-0 break-words text-[10.5px] font-medium leading-tight text-[var(--ink)]">
                                {language === 'vi' ? s.nameVi : s.nameEn}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 5. Live 3D Caseback Laser Engraving Plate */}
                    <EngravingPlateControl
                      engraving={config.engraving}
                      serialNumber={config.serialNumber}
                      label={copy.configEngraving}
                      inspectLabel={copy.engravingInspect}
                      placeholder={copy.engravingPlaceholder}
                      serialLabel={copy.serialLabel}
                      regenerateLabel={copy.regenerateSerial}
                      onInspectCaseback={handleInspectCaseback}
                      onCommitEngraving={handleCommitEngraving}
                      onImmediateEngravingChange={handleImmediateEngravingChange}
                      onRegenerateSerial={handleRegenerateSerial}
                    />
                  </div>
                </div>

                {/* Primary Boutique Acquisition CTAs */}
                <div className="space-y-2 border-t border-[var(--border)] bg-[var(--surface-elevated)] px-3.5 py-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="save-build-btn"
                      onClick={handleSaveToVault}
                      className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-2 font-mono-tech text-[10px] font-semibold leading-tight text-[var(--ink)] transition hover:border-[var(--gold)] hover:text-[var(--gold-text)]"
                    >
                      <VaultIcon className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]" />
                      <span>{vaultSavedToast ? copy.savedNotice : copy.saveToVault}</span>
                    </button>

                    <button
                      type="button"
                      data-testid="open-cert-btn"
                      onClick={() => setCertModalOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-2 font-mono-tech text-[10px] font-semibold leading-tight text-[var(--ink)] transition hover:border-[var(--gold)] hover:text-[var(--gold-text)]"
                    >
                      <DocumentIcon className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]" />
                      <span>{copy.openCertificate}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    data-testid="open-checkout-btn"
                    onClick={() => setCheckoutModalOpen(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-[2px] border border-[#b58931] bg-[#0d2b20] px-3.5 py-2.5 font-mono-tech text-[10.5px] font-semibold tracking-[0.14em] text-[#f7f3eb] uppercase shadow-md transition hover:bg-[#143d2e]"
                  >
                    <QrIcon className="h-4 w-4 shrink-0 text-[#d8b263]" />
                    <span>{copy.acquireVietQr}</span>
                  </button>

                  <p className="text-center font-mono-tech text-[9px] tracking-wide text-[var(--muted)]">
                    {copy.enterpriseLicenseTag}
                  </p>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* CONSOLIDATED BELOW-FOLD WORKBENCH DEEP LABS (STRICTLY DEFERRED POST-T=0 CHUNK) */}
        <div className="min-h-[1040px]">
          {deepWorkbenchMounted ? (
            <Suspense
              fallback={
                <section
                  id="timegrapher-bench"
                  className="min-h-[1040px] border-t border-[var(--border)] bg-[var(--bg)] py-16 text-center font-mono-tech text-xs text-[var(--muted)]"
                >
                  CALIBRATING GENEVA HOROLOGY LABS...
                </section>
              }
            >
              <WorkbenchDeep
                activeTab={activeLabTab}
                onSelectTab={setActiveLabTab}
                calibreId={deferredConfig.calibreId}
                activeCaseMetalId={deferredConfig.caseMetalId}
                serialNumber={deferredConfig.serialNumber}
                powerReserveHours={powerReserveHours}
                onChangePowerReserve={setPowerReserveHours}
                onWindCrown={handleWindCrown}
                temperatureC={temperatureC}
                onChangeTemperature={setTemperatureC}
                coscReport={coscReport}
                laps={laps}
                onBeatErrorChange={handleTimegrapherBeatError}
                onSelectCalibre={handleSelectCalibre}
                vault={vault}
                onLoadVaultBuild={handleLoadVaultBuild}
                onDeleteVaultBuild={handleDeleteVaultBuild}
                onExportCurrentJson={handleExportJson}
                onExportCurrentCsv={handleExportCsv}
                currency={currency}
                language={language}
                copy={copy}
              />
            </Suspense>
          ) : (
            <section
              id="timegrapher-bench"
              className="min-h-[1020px] border-t border-[var(--border)] bg-[var(--bg)] py-16 text-center"
            >
              <div className="mx-auto max-w-2xl px-4">
                <p className="font-mono-tech text-[10px] font-semibold tracking-[0.22em] uppercase text-[var(--gold-text)]">
                  {copy.tgBadge}
                </p>
                <p className="mt-2 font-serif-luxury text-2xl font-semibold text-[var(--ink)]">
                  {copy.tgTitle}
                </p>
                <button
                  type="button"
                  onClick={() => startTransition(() => setDeepWorkbenchMounted(true))}
                  className="mt-4 inline-flex items-center rounded-[2px] border border-[#b58931] bg-[#0d2b20] px-4 py-2 font-mono-tech text-[10.5px] font-semibold tracking-[0.16em] uppercase text-[#f7f3eb] transition hover:bg-[#143d2e]"
                >
                  {language === 'vi' ? 'M\u1edf T\u1ed5 H\u1ee3p Ki\u1ec3m \u0110\u1ecbnh COSC & Witschi' : 'Mount COSC & Witschi Suites'}
                </button>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Geneva Racing Emerald Haute Horlogerie Maison Footer */}
      <footer className="no-print border-t-2 border-[#b58931]/80 bg-[#0d2b20] py-10 text-[#f7f3eb]">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-3.5 px-4 text-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <span
              className="h-px w-12 bg-gradient-to-r from-transparent to-[#b58931]"
              aria-hidden="true"
            />
            <CrestIcon className="h-6 w-6 text-[#d8b263]" />
            <span
              className="h-px w-12 bg-gradient-to-l from-transparent to-[#b58931]"
              aria-hidden="true"
            />
          </div>
          <span className="font-serif-luxury text-2xl font-semibold tracking-[0.26em] text-[#fffdf9]">
            CHRONOS GEN&Egrave;VE
          </span>
          <p className="max-w-2xl font-mono-tech text-[10.5px] leading-relaxed tracking-wider text-[#cfc6b4]">
            {copy.footerTagline}
          </p>
        </div>
      </footer>

      {/* Atelier Keyboard Shortcut Legend Pill (Zero, Rule 11) */}
      {shortcutsOpen && (
        <div
          role="dialog"
          aria-label={language === 'vi' ? 'Ph\u00edm t\u1eaft Atelier' : 'Atelier Keyboard Shortcuts'}
          data-testid="studio-shortcut-legend"
          className="no-print fixed right-4 bottom-4 z-50 w-[min(320px,calc(100vw-2rem))] rounded-[3px] border border-[#b58931]/75 bg-[#0d2b20]/96 p-3.5 text-[#f7f3eb] shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#b58931]/40 pb-1.5">
            <span className="font-mono-tech text-[10px] font-bold tracking-[0.18em] text-[#e8c97e] uppercase">
              {language === 'vi' ? 'PH\u00cdM T\u1eaeT ATELIER' : 'ATELIER SHORTCUTS'}
            </span>
            <button
              type="button"
              onClick={() => setShortcutsOpen(false)}
              className="rounded-[2px] px-1.5 py-0.5 font-mono-tech text-[10px] text-[#cfc6b4] hover:text-white cursor-pointer"
            >
              ESC
            </button>
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono-tech text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#cfc6b4]">{language === 'vi' ? 'G\u00f3c m\u00e1y 3D' : '3D Cameras'}</dt>
              <dd className="rounded-[2px] border border-[#b58931]/60 bg-[#061811] px-1.5 py-0.5 text-[10px] font-semibold text-[#e8c97e]">
                1-7
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#cfc6b4]">{language === 'vi' ? 'Ch\u1ea1y/D\u1eebng' : 'Play/Pause'}</dt>
              <dd className="rounded-[2px] border border-[#b58931]/60 bg-[#061811] px-1.5 py-0.5 text-[10px] font-semibold text-[#e8c97e]">
                Space
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#cfc6b4]">{language === 'vi' ? '\u0110\u1eb7t l\u1ea1i cam' : 'Reset Cam'}</dt>
              <dd className="rounded-[2px] border border-[#b58931]/60 bg-[#061811] px-1.5 py-0.5 text-[10px] font-semibold text-[#e8c97e]">
                R
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#cfc6b4]">{language === 'vi' ? 'Ng\u00f4n ng\u1eef' : 'Language'}</dt>
              <dd className="rounded-[2px] border border-[#b58931]/60 bg-[#061811] px-1.5 py-0.5 text-[10px] font-semibold text-[#e8c97e]">
                L
              </dd>
            </div>
            <div className="col-span-2 flex items-center justify-between gap-2 border-t border-[#b58931]/30 pt-1.5">
              <dt className="text-[#cfc6b4]">
                {language === 'vi' ? '\u1ea8n/Hi\u1ec7n ph\u00edm t\u1eaft' : 'Toggle shortcuts'}
              </dt>
              <dd className="rounded-[2px] border border-[#b58931]/60 bg-[#061811] px-1.5 py-0.5 text-[10px] font-semibold text-[#e8c97e]">
                ?
              </dd>
            </div>
          </dl>
        </div>
      )}

      {/* Printable A4 COSC Authenticity Certificate Modal (Lazy-loaded on demand) */}
      {certModalOpen && (
        <Suspense fallback={null}>
          <CertificateModal
            open={certModalOpen}
            onClose={() => setCertModalOpen(false)}
            config={
              latestEngravingRef.current !== config.engraving
                ? { ...config, engraving: latestEngravingRef.current }
                : config
            }
            coscReport={coscReport}
            currency={currency}
            language={language}
            copy={copy}
            onExportJson={handleExportJson}
            onExportCsv={handleExportCsv}
          />
        </Suspense>
      )}

      {/* MBBank VietQR Acquisition & Commercial License Checkout Modal (Lazy-loaded on demand) */}
      {checkoutModalOpen && (
        <Suspense fallback={null}>
          <CheckoutModal
            open={checkoutModalOpen}
            onClose={() => setCheckoutModalOpen(false)}
            config={
              latestEngravingRef.current !== config.engraving
                ? { ...config, engraving: latestEngravingRef.current }
                : config
            }
            currency={currency}
            copy={copy}
          />
        </Suspense>
      )}

      {/* Interactive 4-File Engineering Documentation Dossier Drawer (Lazy-loaded on demand) */}
      {docsModalOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            open={docsModalOpen}
            onClose={() => setDocsModalOpen(false)}
            language={language}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
