import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalibreSpecsSection } from './components/CalibreSpecsSection';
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
} from './engines/timegrapherEngine';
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

// Code-split heavy v4.0 3D Master Watchmaker Workbench (Three.js + Loupe + Magnet Lab), Witschi Timegrapher, COSC/Isochronism/Provenance labs & modals
const WatchmakerStageWorkbench = lazy(() => import('./scene/WatchmakerStageWorkbench'));
const WatchmakerTimegrapher = lazy(() => import('./components/WatchmakerTimegrapher'));
const ChronometerLab = lazy(() => import('./components/ChronometerLab'));
const IsochronismTorqueLab = lazy(() => import('./components/IsochronismTorqueLab'));
const AuctionProvenancePanel = lazy(() => import('./components/AuctionProvenancePanel'));
const CertificateModal = lazy(() => import('./components/CertificateModal'));
const CheckoutModal = lazy(() => import('./components/CheckoutModal'));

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
  // Default Geneva Haute Horlogerie Ivory & Racing Emerald Salon ('light'); Nocturne toggle preserved ('dark')
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [currency, setCurrency] = useState<Currency>('VND');
  const [config, setConfig] = useState<WatchConfiguration>(DEFAULT_WATCH_CONFIG);

  // 3D Stage & Mechanical Simulation State
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hero');
  const [explodeProgress, setExplodeProgress] = useState(0);
  const [selectedAnatomyLayer, setSelectedAnatomyLayer] = useState<number>(3);
  const [lumeNight, setLumeNight] = useState(false);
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
  const [movementPaused, setMovementPaused] = useState(false);
  const [resetCameraSeq, setResetCameraSeq] = useState(0);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const copy = I18N[language];
  const activeCalibre = getCalibreById(config.calibreId);
  const pricing = useMemo(() => computeWatchPricing(config), [config]);
  const coscReport = useMemo(
    () => computeCoscAudit(config.calibreId, powerReserveHours, temperatureC),
    [config.calibreId, powerReserveHours, temperatureC],
  );

  // Sync HTML data-theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Keep Web Audio escapement frequency & beat error synchronized with selected calibre
  useEffect(() => {
    escapementSynth.setFrequencyHz(activeCalibre.frequencyHz);
    escapementSynth.setBeatErrorMs(coscReport.beatErrorMs);
  }, [activeCalibre.frequencyHz, coscReport.beatErrorMs]);

  // Clean up audio engine on unmount
  useEffect(() => {
    return () => {
      escapementSynth.dispose();
    };
  }, []);

  // Clamp power reserve if switching to a calibre with smaller max reserve
  useEffect(() => {
    setPowerReserveHours((prev) => Math.min(prev, activeCalibre.powerReserveHours));
  }, [activeCalibre.powerReserveHours]);

  // Live Chronograph High-Resolution RAF Ticker (pauses cleanly when tab hidden)
  useEffect(() => {
    if (!chronoRunning) {
      chronoAnchorRef.current = null;
      return;
    }
    chronoAnchorRef.current = performance.now();
    let raf = 0;
    let isDisposed = false;

    const tick = (now: number) => {
      raf = 0;
      if (isDisposed || document.hidden) return;
      if (chronoAnchorRef.current !== null) {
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

  // Camera Preset Selection (smartly syncs Exploded & Lume Night states)
  const handleSelectCamera = useCallback((preset: CameraPresetId) => {
    setCameraPreset(preset);
    if (preset === 'exploded') {
      setExplodeProgress((prev) => (prev < 0.35 ? 0.85 : prev));
    } else if (preset !== 'hero') {
      setExplodeProgress(0);
    }
    if (preset === 'lume') {
      setLumeNight(true);
    } else if (preset !== 'tourbillon') {
      setLumeNight(false);
    }
  }, []);

  // VIP Pro Atelier Keyboard Shortcuts (1-7 camera presets, Space play/pause movement, R reset view, L EN/VI, ? legend)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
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
  }, [certModalOpen, checkoutModalOpen, handleSelectCamera, shortcutsOpen]);

  const handleExplodeChange = (val: number) => {
    setExplodeProgress(val);
    if (val >= 0.15) {
      setSelectedAnatomyLayer(resolveLayerFromExplode(val).layerNumber);
    }
    if (val >= 0.2 && cameraPreset !== 'exploded') {
      setCameraPreset('exploded');
    } else if (val === 0 && cameraPreset === 'exploded') {
      setCameraPreset('hero');
    }
  };

  const handleSelectAnatomyLayer = (layerNumber: number) => {
    const layer = getCalibreAnatomyLayer(layerNumber);
    setSelectedAnatomyLayer(layer.layerNumber);
    setExplodeProgress(layer.explodeTarget);
    setCameraPreset('exploded');
  };

  const handleTimegrapherBeatError = useCallback((ms: number) => {
    escapementSynth.setBeatErrorMs(ms);
  }, []);

  const activeAnatomyLayer = useMemo(
    () => getCalibreAnatomyLayer(selectedAnatomyLayer),
    [selectedAnatomyLayer],
  );

  const handleToggleLume = () => {
    setLumeNight((prev) => {
      const next = !prev;
      if (next) setCameraPreset('lume');
      else if (cameraPreset === 'lume') setCameraPreset('hero');
      return next;
    });
  };

  const handleToggleSound = () => {
    const running = escapementSynth.toggle();
    setSoundActive(running);
  };

  const handleWindCrown = () => {
    setPowerReserveHours((prev) => windMainspring(config.calibreId, prev, 12));
    setWindPulseCount((c) => c + 1);
    escapementSynth.playCrownClick();
  };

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

  // 4H Flyback Reset Pusher:
  // - While RUNNING: records split & instantaneously snaps to 00:00.0 while STAYING RUNNING (Geneva Flyback!)
  // - While STOPPED: resets cleanly to IDLE at 00:00.0 and clears laps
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
    const entry = createVaultBuild(config, coscReport);
    setVault((prev) => {
      const next = [entry, ...prev].slice(0, 20);
      persistCollectorVault(next);
      return next;
    });
    setVaultSavedToast(true);
    window.setTimeout(() => setVaultSavedToast(false), 2200);
  };

  const handleDeleteVaultBuild = (id: string) => {
    setVault((prev) => {
      const next = prev.filter((item) => item.id !== id);
      persistCollectorVault(next);
      return next;
    });
  };

  const handleExportJson = () => {
    const content = serializeDossierJsonBom(config, coscReport);
    downloadTextFile(`${config.serialNumber}_dossier.json`, content, 'application/json');
  };

  const handleExportCsv = () => {
    const content = serializeDossierCsvBom(config, coscReport);
    downloadTextFile(`${config.serialNumber}_cosc_audit.csv`, content, 'text/csv');
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      {/* Centered Geneva Haute Horlogerie Swiss Maison Masthead */}
      <header className="no-print sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md">
        {/* Top Racing Emerald & Brushed 18K Gold Ribbon */}
        <div className="h-1.5 w-full bg-[#0d2b20] border-b border-[#b58931]/70" />

        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
          {/* Tier 1: Symmetric Maison Masthead — Centered Crest & Wordmark */}
          <div className="grid grid-cols-2 items-center gap-y-2 py-2 sm:grid-cols-[1fr_auto_1fr] sm:gap-y-0 sm:py-2.5">
            {/* Centered Swiss Maison Brand Crest & Wordmark */}
            <a
              href="#atelier-stage"
              className="col-span-2 flex flex-col items-center text-center sm:col-span-1 sm:order-2"
            >
              <div className="flex items-center gap-3">
                <span className="h-px w-7 bg-gradient-to-r from-transparent to-[var(--gold)] sm:w-12" />
                <CrestIcon className="h-5 w-5 shrink-0 text-[var(--gold)] sm:h-6 sm:w-6" />
                <span className="h-px w-7 bg-gradient-to-l from-transparent to-[var(--gold)] sm:w-12" />
              </div>
              <span className="mt-0.5 block font-serif-luxury text-xl font-semibold leading-none tracking-[0.28em] text-[var(--ink)] sm:text-[25px]">
                {copy.brandName}
              </span>
              <span className="mt-0.5 block font-mono-tech text-[8.5px] font-medium tracking-[0.26em] text-[var(--gold-text)] sm:text-[9px]">
                {copy.brandOrigin}
              </span>
            </a>

            {/* Left Salon Utilities: 4Hz Escapement Audio & Currency */}
            <div className="flex items-center justify-start gap-1.5 sm:order-1">
              <button
                type="button"
                data-testid="sound-toggle-btn"
                onClick={handleToggleSound}
                title={soundActive ? copy.soundOn : copy.soundOff}
                className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-1.5 font-mono-tech text-[10px] font-medium tracking-wider transition sm:px-2.5 sm:text-[10.5px] ${
                  soundActive
                    ? 'border-[#b58931] bg-[#0d2b20] text-[#ebd39c]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)] hover:text-[var(--ink)]'
                }`}
              >
                {soundActive ? <SoundOnIcon className="h-3.5 w-3.5" /> : <SoundOffIcon className="h-3.5 w-3.5" />}
                <span className="hidden lg:inline">{soundActive ? copy.soundOn : copy.soundOff}</span>
              </button>

              <button
                type="button"
                data-testid="currency-toggle-btn"
                onClick={() => setCurrency((c) => (c === 'VND' ? 'USD' : 'VND'))}
                className="inline-flex rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 font-mono-tech text-[10px] font-semibold tracking-wider text-[var(--ink-secondary)] transition hover:border-[var(--gold)] hover:text-[var(--ink)] sm:px-2.5 sm:text-[10.5px]"
              >
                {currency}
              </button>
            </div>

            {/* Right Salon Utilities: Language, Theme & Acquire VietQR */}
            <div className="flex items-center justify-end gap-1.5 sm:order-3">
              <button
                type="button"
                data-testid="lang-toggle-btn"
                onClick={() => setLanguage((l) => (l === 'en' ? 'vi' : 'en'))}
                className="rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 font-mono-tech text-[10px] font-semibold tracking-wider text-[var(--ink-secondary)] transition hover:border-[var(--gold)] hover:text-[var(--ink)] sm:px-2.5 sm:text-[10.5px]"
              >
                {language.toUpperCase()}
              </button>

              <button
                type="button"
                data-testid="btn-shortcuts-toggle"
                aria-expanded={shortcutsOpen}
                aria-label={language === 'vi' ? 'Phím tắt Atelier (?)' : 'Atelier keyboard shortcuts (?)'}
                title={language === 'vi' ? 'Phím tắt (?)' : 'Shortcuts (?)'}
                onClick={() => setShortcutsOpen((prev) => !prev)}
                className={`hidden h-[30px] w-[30px] items-center justify-center rounded-[2px] border font-mono-tech text-[11px] font-semibold transition sm:inline-flex cursor-pointer ${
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
                aria-label="Toggle Geneva Ivory or Nocturne Salon Theme"
                className="rounded-[2px] border border-[var(--border)] bg-[var(--bg)] p-1.5 text-[var(--ink-secondary)] transition hover:border-[var(--gold)] hover:text-[var(--gold-text)]"
              >
                {theme === 'dark' ? (
                  <SunIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                ) : (
                  <MoonIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                )}
              </button>

              <button
                type="button"
                data-testid="header-acquire-btn"
                onClick={() => setCheckoutModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#b58931] bg-[#0d2b20] px-2.5 py-1.5 font-mono-tech text-[10px] font-semibold tracking-wider text-[#f7f3eb] transition hover:bg-[#143d2e] sm:px-3.5 sm:text-[10.5px]"
              >
                <QrIcon className="h-3.5 w-3.5 text-[#d8b263]" />
                <span className="hidden md:inline">{copy.acquireCta}</span>
                <span className="md:hidden">QR</span>
              </button>
            </div>
          </div>

          {/* Brushed 18K Champagne Gold Divider Rule */}
          <div className="gold-rule hidden w-full sm:block" />

          {/* Tier 2: Centered Haute Horlogerie Boutique Navigation */}
          <nav
            aria-label="Primary Maison Navigation"
            className="hidden flex-wrap items-center justify-center gap-x-4 gap-y-1 py-1.5 text-[10px] font-medium tracking-[0.2em] uppercase text-[var(--ink-secondary)] sm:flex lg:gap-x-6"
          >
            <a href="#atelier-stage" className="transition hover:text-[var(--gold-text)]">
              {copy.navAtelier}
            </a>
            <span className="h-1 w-1 rotate-45 bg-[var(--gold)]/70" aria-hidden="true" />
            <a href="#timegrapher-bench" className="transition hover:text-[var(--gold-text)]">
              {copy.navTimegrapher}
            </a>
            <span className="h-1 w-1 rotate-45 bg-[var(--gold)]/70" aria-hidden="true" />
            <a href="#chronometer-lab" className="transition hover:text-[var(--gold-text)]">
              {copy.navChronometer}
            </a>
            <span className="h-1 w-1 rotate-45 bg-[var(--gold)]/70" aria-hidden="true" />
            <a href="#isochronism-lab" className="transition hover:text-[var(--gold-text)]">
              {copy.navIsochronism}
            </a>
            <span className="h-1 w-1 rotate-45 bg-[var(--gold)]/70" aria-hidden="true" />
            <a href="#auction-provenance" className="transition hover:text-[var(--gold-text)]">
              {copy.navProvenance}
            </a>
            <span className="h-1 w-1 rotate-45 bg-[var(--gold)]/70" aria-hidden="true" />
            <a href="#specifications" className="transition hover:text-[var(--gold-text)]">
              {copy.navSpecs}
            </a>
            <span className="h-1 w-1 rotate-45 bg-[var(--gold)]/70" aria-hidden="true" />
            <a href="#collector-vault" className="transition hover:text-[var(--gold-text)]">
              {copy.navVault} ({vault.length})
            </a>
          </nav>
        </div>
      </header>

      {/* Main Boutique Salon Content */}
      <main className="no-print">
        {/* HERO SECTION: FRAMED VELVET-EMERALD 3D TOURBILLON PEDESTAL + BESPOKE COMMISSION FOLIO */}
        <section
          id="atelier-stage"
          className="atelier-linen relative scroll-mt-28 py-4 lg:py-6"
        >
          <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
            {/* Editorial Geneva Salon Reference Bar */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
              <div className="flex items-center gap-3">
                <span className="h-px w-6 bg-[var(--gold)]" aria-hidden="true" />
                <span className="font-mono-tech text-[10px] font-semibold tracking-[0.24em] text-[var(--gold-text)] uppercase">
                  {copy.heroBadge}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono-tech text-[10px] tracking-[0.16em] text-[var(--muted)]">
                <span>REF. {activeCalibre.code}</span>
                <span className="text-[var(--gold)]">/</span>
                <span className="font-semibold text-[var(--ink)]">{config.serialNumber}</span>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
              {/* LEFT 8 COLUMNS: FRAMED VELVET-EMERALD 3D TOURBILLON DISPLAY PEDESTAL */}
              <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
                {/* Deep Geneva Racing Emerald Pedestal Frame with 18K Champagne Gold Corner Ticks */}
                <div className="vitrine-pedestal relative rounded-[3px] border border-[#b58931]/65 p-2.5 sm:p-3.5">
                  {/* Architectural 18K Champagne Gold Corner Ticks (TL, TR, BL, BR) */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 left-1.5 z-20 h-4 w-4 border-t-2 border-l-2 border-[#d8b263]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 right-1.5 z-20 h-4 w-4 border-t-2 border-r-2 border-[#d8b263]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1.5 left-1.5 z-20 h-4 w-4 border-b-2 border-l-2 border-[#d8b263]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-1.5 bottom-1.5 z-20 h-4 w-4 border-r-2 border-b-2 border-[#d8b263]"
                  />

                  {/* Subtle Horological Cardinal Ticks on Inner Bezel */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 left-1/2 z-20 h-2 w-px -translate-x-1/2 bg-[#d8b263]/75"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1.5 left-1/2 z-20 h-2 w-px -translate-x-1/2 bg-[#d8b263]/75"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-1.5 z-20 h-px w-2 -translate-y-1/2 bg-[#d8b263]/75"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 right-1.5 z-20 h-px w-2 -translate-y-1/2 bg-[#d8b263]/75"
                  />

                  {/* Interactive v4.0 Master Watchmaker 3D Workbench Stage (Code-Split) */}
                  <Suspense
                    fallback={
                      <div className="vitrine-stage flex h-[410px] w-full flex-col items-center justify-center gap-3 rounded-[2px] border border-[#b58931]/35 text-[#d8b263] sm:h-[550px] lg:h-[608px]">
                        <CrestIcon className="h-9 w-9 animate-pulse" />
                        <span className="font-mono-tech text-[10px] tracking-[0.26em] uppercase text-[#cfc6b4]">
                          CALIBRATING GENEVA WATCHMAKER WORKBENCH...
                        </span>
                      </div>
                    }
                  >
                    <WatchmakerStageWorkbench
                      config={config}
                      cameraPreset={cameraPreset}
                      explodeProgress={explodeProgress}
                      selectedAnatomyLayer={selectedAnatomyLayer}
                      lumeNight={lumeNight}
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
                      onChangeTimeWarp={setTimeWarp}
                      onToggleLume={handleToggleLume}
                      onExplodeChange={handleExplodeChange}
                      onCrownWindTurns={handleCrownWindTurns}
                      onChronoStartStop={handleChronoToggle}
                      onChronoFlybackReset={handleChronoFlybackReset}
                      onChronoSplitLap={handleChronoLap}
                    />
                  </Suspense>
                </div>

                {/* 7 Cinematic Macro Camera Atelier Rail */}
                <div className="flex flex-wrap items-center gap-1.5 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-2">
                  {CAMERA_ORDER.map((cam) => {
                    const active = cameraPreset === cam;
                    return (
                      <button
                        key={cam}
                        type="button"
                        data-testid={`cam-${cam}`}
                        onClick={() => handleSelectCamera(cam)}
                        className={`flex-1 basis-[calc(33%-6px)] rounded-[2px] border px-2.5 py-2 font-mono-tech text-[10.5px] tracking-wide whitespace-nowrap transition sm:basis-auto ${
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

                {/* Interactive 7-Layer Exploded Calibre Anatomy Inspector (Poincon de Geneve) */}
                <div
                  data-testid="calibre-anatomy-inspector"
                  className="maison-folio rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-3 sm:p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                    <div className="flex items-center gap-2">
                      <LayersIcon className="h-3.5 w-3.5 text-[var(--gold)]" />
                      <span className="font-mono-tech text-[9.5px] font-semibold tracking-[0.18em] uppercase text-[var(--gold-text)]">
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

                  {/* Clickable 7 Calibre Anatomy Plates (01 Mainplate .. 07 Sapphire Crystal) */}
                  <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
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
                            className={`block text-[9px] tracking-widest ${
                              isFocused ? 'text-[#d8b263]' : 'text-[var(--gold-text)]'
                            }`}
                          >
                            PLATE {layer.code}
                          </span>
                          <span className="block truncate">
                            {(language === 'vi' ? layer.shortLabelVi : layer.shortLabelEn).replace(/^\d{2}\s+/, '')}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Layer Geneva Seal Finish Specification Strip */}
                  <div
                    data-testid="anatomy-spec-card"
                    className="mt-2.5 grid gap-2 rounded-[2px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5 sm:grid-cols-3"
                  >
                    <div>
                      <span className="block font-mono-tech text-[9px] tracking-[0.14em] uppercase text-[var(--muted)]">
                        {copy.anatomyHallmark}
                      </span>
                      <p className="mt-0.5 text-[11px] font-medium text-[var(--ink)]">
                        {language === 'vi'
                          ? activeAnatomyLayer.hallmarkFinishVi
                          : activeAnatomyLayer.hallmarkFinishEn}
                      </p>
                    </div>
                    <div>
                      <span className="block font-mono-tech text-[9px] tracking-[0.14em] uppercase text-[var(--muted)]">
                        {copy.anatomyMetallurgy}
                      </span>
                      <p className="mt-0.5 text-[11px] font-medium text-[var(--ink)]">
                        {language === 'vi'
                          ? activeAnatomyLayer.metallurgyVi
                          : activeAnatomyLayer.metallurgyEn}
                      </p>
                    </div>
                    <div className="flex flex-col justify-between sm:items-end sm:text-right">
                      <span className="block font-mono-tech text-[9px] tracking-[0.14em] uppercase text-[var(--muted)]">
                        {copy.anatomyTolerance}
                      </span>
                      <span className="mt-0.5 inline-flex self-start rounded-[2px] border border-[#b58931]/65 bg-[#0d2b20] px-2 py-0.5 font-mono-tech text-[10.5px] font-semibold text-[#ebd39c] sm:self-end">
                        {activeAnatomyLayer.code}/07 &bull; {activeAnatomyLayer.toleranceSpec}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT 4 COLUMNS: BESPOKE GENEVA MAISON COMMISSION FOLIO */}
              <aside className="maison-folio flex min-w-0 flex-col justify-between overflow-hidden rounded-[3px] border border-[var(--border)] bg-[var(--surface)] lg:col-span-4">
                <div>
                  {/* Deep Geneva Racing Emerald Header Plaque */}
                  <div className="border-b-2 border-[#b58931] bg-[#0d2b20] px-4 py-3.5 text-[#f7f3eb] sm:px-5">
                    <p className="font-mono-tech text-[9.5px] font-semibold tracking-[0.22em] text-[#d8b263] uppercase">
                      {copy.configTitle}
                    </p>
                    <h1 className="mt-0.5 font-serif-luxury text-2xl font-semibold leading-tight tracking-wide text-[#fffdf9] sm:text-[26px]">
                      {activeCalibre.name}
                    </h1>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#d2cab9]">
                      {language === 'vi' ? activeCalibre.subtitleVi : activeCalibre.subtitleEn}
                    </p>

                    <div className="mt-2.5 flex items-baseline justify-between gap-2 border-t border-[#b58931]/35 pt-2.5">
                      <span className="font-mono-tech text-[9px] tracking-[0.14em] uppercase text-[#c7bda9]">
                        {copy.priceValuation}
                      </span>
                      <span
                        data-testid="live-price-readout"
                        className="shrink-0 whitespace-nowrap font-mono-tech text-[15px] font-bold text-[#e8c97e]"
                      >
                        {formatCurrency(pricing.totalVnd, currency)}
                      </span>
                    </div>
                  </div>

                  {/* Configurator Atelier Specifications */}
                  <div className="space-y-2.5 p-4">
                    {/* 1. Calibre Selector */}
                    <div>
                      <p className="font-mono-tech text-[9.5px] font-semibold tracking-[0.18em] uppercase text-[var(--muted)]">
                        {copy.configCalibre}
                      </p>
                      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                        {CALIBRES.map((cal) => {
                          const active = config.calibreId === cal.id;
                          return (
                            <button
                              key={cal.id}
                              type="button"
                              onClick={() => setConfig((prev) => ({ ...prev, calibreId: cal.id }))}
                              className={`rounded-[2px] border px-2 py-2 text-left transition ${
                                active
                                  ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                                  : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <span className="block font-mono-tech text-[9.5px] font-bold text-[var(--gold-text)]">
                                {cal.code.replace('CAL. ', '')}
                              </span>
                              <span className="block truncate text-[11px] font-medium text-[var(--ink)]">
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
                      <p className="font-mono-tech text-[9.5px] font-semibold tracking-[0.18em] uppercase text-[var(--muted)]">
                        {copy.configMetal}
                      </p>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        {CASE_METALS.map((m) => {
                          const active = config.caseMetalId === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setConfig((prev) => ({ ...prev, caseMetalId: m.id }))}
                              className={`flex items-center gap-2 rounded-[2px] border px-2.5 py-2 text-left transition ${
                                active
                                  ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                                  : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <span
                                className="h-3.5 w-3.5 shrink-0 rounded-full border border-[var(--border-strong)] shadow-inner"
                                style={{ backgroundColor: m.hex }}
                              />
                              <span className="truncate text-[11px] font-medium text-[var(--ink)]">
                                {language === 'vi' ? m.nameVi : m.nameEn}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3. Skeleton Dial Finish */}
                    <div>
                      <p className="font-mono-tech text-[9.5px] font-semibold tracking-[0.18em] uppercase text-[var(--muted)]">
                        {copy.configDial}
                      </p>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        {DIAL_FINISHES.map((d) => {
                          const active = config.dialFinishId === d.id;
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => setConfig((prev) => ({ ...prev, dialFinishId: d.id }))}
                              className={`flex items-center gap-2 rounded-[2px] border px-2.5 py-2 text-left transition ${
                                active
                                  ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                                  : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <span
                                className="h-3.5 w-3.5 shrink-0 rounded-full border border-[var(--border-strong)]"
                                style={{ backgroundColor: d.bridgeHex }}
                              />
                              <span className="truncate text-[11px] font-medium text-[var(--ink)]">
                                {language === 'vi' ? d.nameVi : d.nameEn}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 4. Strap / Bracelet */}
                    <div>
                      <p className="font-mono-tech text-[9.5px] font-semibold tracking-[0.18em] uppercase text-[var(--muted)]">
                        {copy.configStrap}
                      </p>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        {STRAP_OPTIONS.map((s) => {
                          const active = config.strapId === s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setConfig((prev) => ({ ...prev, strapId: s.id }))}
                              className={`flex items-center gap-2 rounded-[2px] border px-2.5 py-2 text-left transition ${
                                active
                                  ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                                  : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <span
                                className="h-3 w-3 shrink-0 rounded-[1px] border border-[var(--border-strong)]"
                                style={{ backgroundColor: s.hex }}
                              />
                              <span className="truncate text-[11px] font-medium text-[var(--ink)]">
                                {language === 'vi' ? s.nameVi : s.nameEn}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 5. Live 3D Caseback Laser Engraving Plate */}
                    <div className="rounded-[2px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="engraving-input"
                          className="font-mono-tech text-[9.5px] font-semibold tracking-[0.16em] uppercase text-[var(--muted)]"
                        >
                          {copy.configEngraving}
                        </label>
                        <button
                          type="button"
                          onClick={() => handleSelectCamera('caseback')}
                          className="font-mono-tech text-[10px] font-semibold text-[var(--gold-text)] hover:underline"
                        >
                          {copy.engravingInspect} &rarr;
                        </button>
                      </div>
                      <input
                        id="engraving-input"
                        data-testid="engraving-input"
                        type="text"
                        maxLength={ENGRAVING_MAX_LEN}
                        value={config.engraving}
                        placeholder={copy.engravingPlaceholder}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            engraving: sanitizeEngraving(e.target.value),
                          }))
                        }
                        className="mt-1.5 w-full rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 font-mono-tech text-xs font-semibold tracking-wider text-[var(--ink)] uppercase outline-none focus:border-[var(--gold)]"
                      />
                      <div className="mt-2 flex items-center justify-between font-mono-tech text-[10px] text-[var(--muted)]">
                        <span>
                          {copy.serialLabel}: <strong className="text-[var(--ink)]">{config.serialNumber}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              serialNumber: generateSerialNumber(),
                            }))
                          }
                          className="font-semibold text-[var(--gold-text)] hover:underline"
                        >
                          {copy.regenerateSerial}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Primary Boutique Acquisition CTAs */}
                <div className="space-y-2 border-t border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="save-vault-btn"
                      onClick={handleSaveToVault}
                      className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-2 font-mono-tech text-[10.5px] font-semibold text-[var(--ink)] transition hover:border-[var(--gold)] hover:text-[var(--gold-text)]"
                    >
                      <VaultIcon className="h-3.5 w-3.5 text-[var(--gold)]" />
                      <span>{vaultSavedToast ? copy.savedNotice : copy.saveToVault}</span>
                    </button>

                    <button
                      type="button"
                      data-testid="open-cert-btn"
                      onClick={() => setCertModalOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-2 font-mono-tech text-[10.5px] font-semibold text-[var(--ink)] transition hover:border-[var(--gold)] hover:text-[var(--gold-text)]"
                    >
                      <DocumentIcon className="h-3.5 w-3.5 text-[var(--gold)]" />
                      <span>{copy.openCertificate}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    data-testid="open-checkout-btn"
                    onClick={() => setCheckoutModalOpen(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-[2px] border border-[#b58931] bg-[#0d2b20] px-4 py-3 font-mono-tech text-[11px] font-semibold tracking-[0.16em] text-[#f7f3eb] uppercase shadow-md transition hover:bg-[#143d2e]"
                  >
                    <QrIcon className="h-4 w-4 text-[#d8b263]" />
                    <span>{copy.acquireVietQr}</span>
                  </button>

                  <p className="pt-0.5 text-center font-mono-tech text-[9.5px] tracking-wide text-[var(--muted)]">
                    {copy.enterpriseLicenseTag}
                  </p>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* SECTION 2-6: DEFERRED HOROLOGY LABS WITH CONTENT-VISIBILITY */}
        <div className="cv-auto">
        {/* SECTION 2: WATCHMAKER ACOUSTIC TIMEGRAPHER BENCH (WITSCHI DOT-TRACE CANVAS, CODE-SPLIT) */}
        <Suspense
          fallback={
            <section
              id="timegrapher-bench"
              className="border-t border-[var(--border)] bg-[var(--bg)] py-16 text-center font-mono-tech text-xs text-[var(--muted)]"
            >
              CALIBRATING WITSCHI ACOUSTIC TIMEGRAPHER...
            </section>
          }
        >
          <WatchmakerTimegrapher
            calibreId={config.calibreId}
            powerReserveHours={powerReserveHours}
            temperatureC={temperatureC}
            language={language}
            copy={copy}
            onBeatErrorChange={handleTimegrapherBeatError}
          />
        </Suspense>

        {/* SECTION 3: COSC CHRONOMETER & 72-HOUR BARREL TORQUE PHYSICS LAB (CODE-SPLIT) */}
        <Suspense
          fallback={
            <section
              id="chronometer-lab"
              className="border-t border-[var(--border)] bg-[var(--bg-subtle)] py-16 text-center font-mono-tech text-xs text-[var(--muted)]"
            >
              LOADING ISO 3159 COSC CHRONOMETER LAB...
            </section>
          }
        >
          <ChronometerLab
            calibreId={config.calibreId}
            powerReserveHours={powerReserveHours}
            onChangePowerReserve={setPowerReserveHours}
            onWindCrown={handleWindCrown}
            temperatureC={temperatureC}
            onChangeTemperature={setTemperatureC}
            coscReport={coscReport}
            laps={laps}
            language={language}
            copy={copy}
          />
        </Suspense>

        {/* SECTION 4: 72-HOUR TWIN-BARREL ISOCHRONISM & MAGNETIC SHOCK LAB (CODE-SPLIT) */}
        <Suspense
          fallback={
            <section
              id="isochronism-lab"
              className="border-t border-[var(--border)] bg-[var(--bg)] py-16 text-center font-mono-tech text-xs text-[var(--muted)]"
            >
              CALIBRATING 72H TWIN-BARREL ISOCHRONISM LAB...
            </section>
          }
        >
          <IsochronismTorqueLab
            calibreId={config.calibreId}
            language={language}
          />
        </Suspense>

        {/* SECTION 5: SECONDARY-MARKET PROVENANCE & 15-YEAR AUCTION VALUATION LEDGER (CODE-SPLIT) */}
        <Suspense
          fallback={
            <section
              id="auction-provenance"
              className="border-t border-[var(--border)] bg-[var(--bg-subtle)] py-16 text-center font-mono-tech text-xs text-[var(--muted)]"
            >
              LOADING GENEVA AUCTION PROVENANCE LEDGER...
            </section>
          }
        >
          <AuctionProvenancePanel
            calibreId={config.calibreId}
            activeCaseMetalId={config.caseMetalId}
            serialNumber={config.serialNumber}
            language={language}
          />
        </Suspense>

        {/* SECTION 6: FLAGSHIP CALIBRE SPECIFICATIONS & PERSISTENT COLLECTOR VAULT */}
        <CalibreSpecsSection
          activeCalibreId={config.calibreId}
          onSelectCalibre={(id) => setConfig((prev) => ({ ...prev, calibreId: id }))}
          vault={vault}
          onLoadVaultBuild={(loaded) => setConfig(loaded)}
          onDeleteVaultBuild={handleDeleteVaultBuild}
          onExportCurrentJson={handleExportJson}
          onExportCurrentCsv={handleExportCsv}
          currency={currency}
          language={language}
          copy={copy}
        />
        </div>
      </main>

      {/* Geneva Racing Emerald Haute Horlogerie Maison Footer */}
      <footer className="no-print border-t-2 border-[#b58931]/80 bg-[#0d2b20] py-12 text-[#f7f3eb]">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-4 text-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <span className="h-px w-12 bg-gradient-to-r from-transparent to-[#b58931]" aria-hidden="true" />
            <CrestIcon className="h-7 w-7 text-[#d8b263]" />
            <span className="h-px w-12 bg-gradient-to-l from-transparent to-[#b58931]" aria-hidden="true" />
          </div>
          <span className="font-serif-luxury text-2xl font-semibold tracking-[0.26em] text-[#fffdf9]">
            CHRONOS GENÈVE
          </span>
          <p className="max-w-2xl font-mono-tech text-[10.5px] leading-relaxed tracking-wider text-[#cfc6b4]">
            {copy.footerTagline}
          </p>
        </div>
      </footer>

      {/* VIP Pro Geneva Atelier Keyboard Shortcut Legend Pill */}
      {shortcutsOpen && (
        <div
          role="dialog"
          aria-label={language === 'vi' ? 'Phím tắt Atelier' : 'Atelier Keyboard Shortcuts'}
          data-testid="studio-shortcut-legend"
          className="no-print fixed right-4 bottom-4 z-50 w-[min(320px,calc(100vw-2rem))] rounded-[3px] border border-[#b58931]/75 bg-[#0d2b20]/96 p-3.5 text-[#f7f3eb] shadow-2xl backdrop-blur-md"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#b58931]/40 pb-1.5">
            <span className="font-mono-tech text-[10px] font-bold tracking-[0.18em] text-[#e8c97e] uppercase">
              {language === 'vi' ? 'PHÍM TẮT ATELIER' : 'ATELIER SHORTCUTS'}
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
              <dt className="text-[#cfc6b4]">{language === 'vi' ? 'Góc máy 3D' : '3D Cameras'}</dt>
              <dd className="rounded-[2px] border border-[#b58931]/60 bg-[#061811] px-1.5 py-0.5 text-[10px] font-semibold text-[#e8c97e]">
                1-7
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#cfc6b4]">{language === 'vi' ? 'Chạy/Dừng' : 'Play/Pause'}</dt>
              <dd className="rounded-[2px] border border-[#b58931]/60 bg-[#061811] px-1.5 py-0.5 text-[10px] font-semibold text-[#e8c97e]">
                Space
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#cfc6b4]">{language === 'vi' ? 'Đặt lại cam' : 'Reset Cam'}</dt>
              <dd className="rounded-[2px] border border-[#b58931]/60 bg-[#061811] px-1.5 py-0.5 text-[10px] font-semibold text-[#e8c97e]">
                R
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#cfc6b4]">{language === 'vi' ? 'Ngôn ngữ' : 'Language'}</dt>
              <dd className="rounded-[2px] border border-[#b58931]/60 bg-[#061811] px-1.5 py-0.5 text-[10px] font-semibold text-[#e8c97e]">
                L
              </dd>
            </div>
            <div className="col-span-2 flex items-center justify-between gap-2 border-t border-[#b58931]/30 pt-1.5">
              <dt className="text-[#cfc6b4]">{language === 'vi' ? 'Ẩn/Hiện bảng phím tắt' : 'Toggle shortcuts'}</dt>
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
            config={config}
            coscReport={coscReport}
            currency={currency}
            language={language}
            copy={copy}
            onExportJson={handleExportJson}
            onExportCsv={handleExportCsv}
          />
        </Suspense>
      )}

      {/* Live MBBank VietQR Acquisition & Commercial License Checkout Modal (Lazy-loaded on demand) */}
      {checkoutModalOpen && (
        <Suspense fallback={null}>
          <CheckoutModal
            open={checkoutModalOpen}
            onClose={() => setCheckoutModalOpen(false)}
            config={config}
            currency={currency}
            copy={copy}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
