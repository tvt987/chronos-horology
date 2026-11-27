import { useEffect, useMemo, useRef, useState } from 'react';
import { CalibreSpecsSection } from './components/CalibreSpecsSection';
import { CertificateModal } from './components/CertificateModal';
import { CheckoutModal } from './components/CheckoutModal';
import { ChronometerLab } from './components/ChronometerLab';
import {
  CrestIcon,
  DocumentIcon,
  FlagIcon,
  LayersIcon,
  MoonIcon,
  PauseIcon,
  PlayIcon,
  QrIcon,
  ResetIcon,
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
  formatChronoTime,
  recordChronographLap,
  windMainspring,
} from './engines/horologyEngine';
import { TourbillonStage3D } from './scene/TourbillonStage3D';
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

const CAMERA_ORDER: CameraPresetId[] = [
  'hero',
  'tourbillon',
  'crown',
  'caseback',
  'exploded',
  'lume',
  'flatlay',
];

const WARP_SPEEDS: TimeWarpSpeed[] = [1, 60, 3600];

export function App() {
  const [language, setLanguage] = useState<Language>('en');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [currency, setCurrency] = useState<Currency>('VND');
  const [config, setConfig] = useState<WatchConfiguration>(DEFAULT_WATCH_CONFIG);

  // 3D Stage & Mechanical Simulation State
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hero');
  const [explodeProgress, setExplodeProgress] = useState(0);
  const [lumeNight, setLumeNight] = useState(false);
  const [timeWarp, setTimeWarp] = useState<TimeWarpSpeed>(1);
  const [soundActive, setSoundActive] = useState(false);

  // Horology Physics & COSC State
  const [powerReserveHours, setPowerReserveHours] = useState(64.0);
  const [temperatureC, setTemperatureC] = useState<ThermalChamberC>(23);
  const [windPulseCount, setWindPulseCount] = useState(0);

  // Chronograph Stopwatch State
  const [chronoRunning, setChronoRunning] = useState(false);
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

  // Live Chronograph High-Resolution RAF Ticker
  useEffect(() => {
    if (!chronoRunning) {
      chronoAnchorRef.current = null;
      return;
    }
    chronoAnchorRef.current = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      if (chronoAnchorRef.current !== null) {
        setChronoElapsedMs(chronoBaseMsRef.current + (now - chronoAnchorRef.current));
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [chronoRunning]);

  // Camera Preset Selection (smartly syncs Exploded & Lume Night states!)
  const handleSelectCamera = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    if (preset === 'exploded') {
      setExplodeProgress((prev) => (prev < 0.35 ? 0.85 : prev));
    } else if (explodeProgress > 0 && preset !== 'hero') {
      setExplodeProgress(0);
    }
    if (preset === 'lume') {
      setLumeNight(true);
    } else if (preset !== 'tourbillon' && lumeNight) {
      setLumeNight(false);
    }
  };

  const handleExplodeChange = (val: number) => {
    setExplodeProgress(val);
    if (val >= 0.2 && cameraPreset !== 'exploded') {
      setCameraPreset('exploded');
    } else if (val === 0 && cameraPreset === 'exploded') {
      setCameraPreset('hero');
    }
  };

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

  const handleChronoToggle = () => {
    setPusherTopPulse((c) => c + 1);
    escapementSynth.playPusherClick();
    if (chronoRunning) {
      chronoBaseMsRef.current = chronoElapsedMs;
      setChronoRunning(false);
    } else {
      chronoBaseMsRef.current = chronoElapsedMs;
      setChronoRunning(true);
    }
  };

  const handleChronoLap = () => {
    setPusherBottomPulse((c) => c + 1);
    escapementSynth.playPusherClick();
    if (chronoElapsedMs > 0 || chronoRunning) {
      const current = chronoRunning && chronoAnchorRef.current !== null
        ? chronoBaseMsRef.current + (performance.now() - chronoAnchorRef.current)
        : chronoElapsedMs;
      setLaps((prev) => recordChronographLap(prev, Math.max(10, current)));
    }
  };

  const handleChronoReset = () => {
    setPusherBottomPulse((c) => c + 1);
    escapementSynth.playPusherClick();
    setChronoRunning(false);
    chronoBaseMsRef.current = 0;
    chronoAnchorRef.current = null;
    setChronoElapsedMs(0);
    setLaps([]);
  };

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
      {/* Sticky Haute Horlogerie Top Navigation */}
      <header className="no-print sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6 lg:px-8">
          {/* Brand Crest */}
          <a href="#atelier-stage" className="flex shrink-0 items-center gap-2">
            <CrestIcon className="h-7 w-7 shrink-0 text-[var(--gold)] sm:h-8 sm:w-8" />
            <div className="leading-none">
              <span className="block font-serif-luxury text-base font-bold tracking-[0.09em] text-[var(--ink)] sm:text-xl sm:tracking-[0.14em]">
                {copy.brandName}
              </span>
              <span className="hidden font-mono-tech text-[9px] tracking-[0.22em] text-[var(--gold)] sm:block">
                {copy.brandOrigin}
              </span>
            </div>
          </a>

          {/* Primary Anchor Links */}
          <nav className="hidden items-center gap-6 text-xs font-medium tracking-wide text-[var(--ink-secondary)] lg:flex">
            <a href="#atelier-stage" className="transition hover:text-[var(--gold)]">
              {copy.navAtelier}
            </a>
            <a href="#chronometer-lab" className="transition hover:text-[var(--gold)]">
              {copy.navChronometer}
            </a>
            <a href="#specifications" className="transition hover:text-[var(--gold)]">
              {copy.navSpecs}
            </a>
            <a href="#collector-vault" className="transition hover:text-[var(--gold)]">
              {copy.navVault} ({vault.length})
            </a>
          </nav>

          {/* Compact Utility & Boutique Controls */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <button
              type="button"
              data-testid="sound-toggle-btn"
              onClick={handleToggleSound}
              title={soundActive ? copy.soundOn : copy.soundOff}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 font-mono-tech text-[10px] font-medium transition sm:px-2.5 sm:text-[11px] ${
                soundActive
                  ? 'border-[var(--gold)] bg-[var(--gold-soft)] text-[var(--gold-bright)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              {soundActive ? <SoundOnIcon className="h-3.5 w-3.5" /> : <SoundOffIcon className="h-3.5 w-3.5" />}
              <span className="hidden xl:inline">{soundActive ? copy.soundOn : copy.soundOff}</span>
            </button>

            <button
              type="button"
              data-testid="currency-toggle-btn"
              onClick={() => setCurrency((c) => (c === 'VND' ? 'USD' : 'VND'))}
              className="hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 font-mono-tech text-[11px] font-semibold text-[var(--ink-secondary)] transition hover:border-[var(--gold)] hover:text-[var(--ink)] sm:inline-flex"
            >
              {currency}
            </button>

            <button
              type="button"
              data-testid="lang-toggle-btn"
              onClick={() => setLanguage((l) => (l === 'en' ? 'vi' : 'en'))}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 font-mono-tech text-[10px] font-semibold text-[var(--ink-secondary)] transition hover:border-[var(--gold)] hover:text-[var(--ink)] sm:text-[11px]"
            >
              {language.toUpperCase()}
            </button>

            <button
              type="button"
              data-testid="theme-toggle-btn"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle Light or Dark Theme"
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--ink-secondary)] transition hover:border-[var(--gold)] hover:text-[var(--gold)]"
            >
              {theme === 'dark' ? <SunIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <MoonIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
            </button>

            <button
              type="button"
              data-testid="header-acquire-btn"
              onClick={() => setCheckoutModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--gold)] px-2.5 py-1.5 font-mono-tech text-[10px] font-bold text-[#08090c] transition hover:bg-[var(--gold-bright)] sm:gap-1.5 sm:px-3 sm:text-[11px]"
            >
              <QrIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{copy.acquireCta}</span>
              <span className="sm:hidden">QR</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="no-print">
        {/* HERO SECTION: 3D MECHANICAL TOURBILLON VITRINE + BESPOKE ATELIER CONFIGURATOR */}
        <section
          id="atelier-stage"
          className="atelier-grid relative py-4 lg:py-5"
        >
          <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
            <div className="grid gap-4 lg:grid-cols-12 lg:items-stretch">
              {/* LEFT 8 COLUMNS: LIVE 3D TOURBILLON STAGE */}
              <div className="flex flex-col gap-2.5 lg:col-span-8">
                <div
                  className={`relative h-[490px] w-full overflow-hidden rounded-2xl border border-[var(--border)] shadow-2xl sm:h-[550px] lg:h-[672px] ${
                    lumeNight ? 'vitrine-stage-lume' : 'vitrine-stage'
                  }`}
                >
                  {/* 3D WebGL Canvas */}
                  <TourbillonStage3D
                    config={config}
                    cameraPreset={cameraPreset}
                    explodeProgress={explodeProgress}
                    lumeNight={lumeNight}
                    timeWarp={timeWarp}
                    powerReserveHours={powerReserveHours}
                    chronoElapsedMs={chronoElapsedMs}
                    windPulseCount={windPulseCount}
                    pusherTopPulseCount={pusherTopPulse}
                    pusherBottomPulseCount={pusherBottomPulse}
                    theme={theme}
                  />

                  {/* Responsive Zero-Overlap Top HUD Bar */}
                  <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)]/70 bg-[var(--bg)]/82 px-2.5 py-1 backdrop-blur-md sm:gap-2 sm:px-3">
                        <span className="beat-dot h-2 w-2 rounded-full bg-[var(--ruby)]" />
                        <span className="font-mono-tech text-[10px] font-semibold tracking-wider text-[var(--ink)]">
                          {activeCalibre.code} • {activeCalibre.frequencyVph.toLocaleString('en-US')} VPH
                        </span>
                      </div>
                      <div className="hidden items-center gap-2 self-start rounded-full border border-[var(--border)]/80 bg-[var(--bg)]/72 px-2.5 py-0.5 font-mono-tech text-[10px] text-[var(--muted)] backdrop-blur-sm sm:inline-flex">
                        <span>{copy.dragHint}</span>
                        <span>•</span>
                        <span className="text-[var(--gold-bright)]">
                          {powerReserveHours.toFixed(0)}h / {activeCalibre.powerReserveHours}h
                        </span>
                      </div>
                    </div>

                    <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
                      <div className="inline-flex items-center rounded-lg border border-[var(--border-strong)]/70 bg-[var(--bg)]/82 p-0.5 backdrop-blur-md">
                        <span className="hidden px-2 font-mono-tech text-[10px] uppercase text-[var(--muted)] sm:inline">
                          {copy.timeWarpLabel}
                        </span>
                        {WARP_SPEEDS.map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => setTimeWarp(spd)}
                            className={`rounded-md px-2 py-1 font-mono-tech text-[10px] font-semibold transition ${
                              timeWarp === spd
                                ? 'bg-[var(--gold)] text-[#08090c]'
                                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                            }`}
                          >
                            {spd}x
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        data-testid="lume-night-btn"
                        onClick={handleToggleLume}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 font-mono-tech text-[10px] font-semibold backdrop-blur-md transition sm:gap-1.5 sm:px-2.5 ${
                          lumeNight
                            ? 'border-[var(--lume)] bg-[var(--lume-soft)] text-[var(--lume)]'
                            : 'border-[var(--border-strong)]/70 bg-[var(--bg)]/82 text-[var(--ink-secondary)] hover:border-[var(--lume)]'
                        }`}
                      >
                        <MoonIcon className="h-3.5 w-3.5" />
                        <span>{copy.lumeNight}</span>
                      </button>
                    </div>
                  </div>

                  {/* Bottom HUD Overlay: Chronograph Strip + Exploded Calibre Slider */}
                  <div className="absolute inset-x-3 bottom-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                    {/* Interactive Chronograph Widget */}
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-strong)]/75 bg-[var(--bg)]/85 px-3 py-2 backdrop-blur-md">
                      <div className="mr-1">
                        <span className="block font-mono-tech text-[9px] tracking-widest uppercase text-[var(--muted)]">
                          {copy.chronoTitle}
                        </span>
                        <span
                          data-testid="chrono-readout"
                          className="font-mono-tech text-sm font-bold text-[var(--ink)]"
                        >
                          {formatChronoTime(chronoElapsedMs)}
                        </span>
                      </div>

                      <button
                        type="button"
                        data-testid="chrono-start-btn"
                        onClick={handleChronoToggle}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-mono-tech text-[10px] font-bold transition ${
                          chronoRunning
                            ? 'bg-[var(--ruby)] text-white'
                            : 'bg-[var(--gold)] text-[#08090c] hover:bg-[var(--gold-bright)]'
                        }`}
                      >
                        {chronoRunning ? <PauseIcon className="h-3 w-3" /> : <PlayIcon className="h-3 w-3" />}
                        <span>{chronoRunning ? copy.chronoPause : copy.chronoStart}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="chrono-lap-btn"
                        onClick={handleChronoLap}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-1.5 font-mono-tech text-[10px] font-semibold text-[var(--ink)] transition hover:border-[var(--gold)]"
                      >
                        <FlagIcon className="h-3 w-3" />
                        <span>{copy.chronoLap}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="chrono-reset-btn"
                        onClick={handleChronoReset}
                        aria-label={copy.chronoReset}
                        className="rounded-md border border-[var(--border)] p-1.5 text-[var(--muted)] transition hover:border-[var(--ruby)] hover:text-[var(--ruby)]"
                      >
                        <ResetIcon className="h-3 w-3" />
                      </button>
                    </div>

                    {/* 7-Layer Exploded Calibre Slider */}
                    <div className="flex items-center gap-3 rounded-xl border border-[var(--border-strong)]/75 bg-[var(--bg)]/85 px-3.5 py-2 backdrop-blur-md sm:min-w-[235px]">
                      <LayersIcon className="h-4 w-4 shrink-0 text-[var(--gold)]" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between font-mono-tech text-[10px]">
                          <span className="uppercase text-[var(--muted)]">{copy.explodedLabel}</span>
                          <span data-testid="explode-pct" className="font-bold text-[var(--gold-bright)]">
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
                          onChange={(e) => handleExplodeChange(Number(e.target.value))}
                          className="horology-slider mt-1"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 7 Cinematic Macro Camera Bar */}
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2">
                  {CAMERA_ORDER.map((cam) => {
                    const active = cameraPreset === cam;
                    return (
                      <button
                        key={cam}
                        type="button"
                        data-testid={`cam-${cam}`}
                        onClick={() => handleSelectCamera(cam)}
                        className={`flex-1 basis-[calc(33%-6px)] rounded-lg px-2.5 py-2 font-mono-tech text-[11px] font-medium whitespace-nowrap transition sm:basis-auto ${
                          active
                            ? 'bg-[var(--gold)] font-bold text-[#08090c]'
                            : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {copy.cameras[cam]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* RIGHT 4 COLUMNS: BESPOKE MAISON CONFIGURATOR */}
              <aside className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xl lg:col-span-4">
                <div className="space-y-3">
                  {/* Active Timepiece Title & Live Valuation */}
                  <div className="border-b border-[var(--border)] pb-3">
                    <p className="font-mono-tech text-[10px] font-semibold tracking-[0.2em] text-[var(--gold)] uppercase">
                      {copy.heroBadge}
                    </p>
                    <h1 className="mt-0.5 font-serif-luxury text-2xl font-bold leading-tight text-[var(--ink)]">
                      {activeCalibre.name}
                    </h1>
                    <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                      {language === 'vi' ? activeCalibre.subtitleVi : activeCalibre.subtitleEn}
                    </p>

                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <span className="font-mono-tech text-[10px] uppercase text-[var(--muted)]">
                        {copy.priceValuation}
                      </span>
                      <span
                        data-testid="live-price-readout"
                        className="font-mono-tech text-base font-bold text-[var(--gold-bright)]"
                      >
                        {formatCurrency(pricing.totalVnd, currency)}
                      </span>
                    </div>
                  </div>

                  {/* 1. Calibre Selector */}
                  <div>
                    <p className="font-mono-tech text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                      {copy.configCalibre}
                    </p>
                    <div className="mt-1 grid grid-cols-3 gap-1.5">
                      {CALIBRES.map((cal) => {
                        const active = config.calibreId === cal.id;
                        return (
                          <button
                            key={cal.id}
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, calibreId: cal.id }))}
                            className={`rounded-lg border px-2 py-1.5 text-left transition ${
                              active
                                ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                                : 'border-[var(--border)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <span className="block font-mono-tech text-[10px] font-bold text-[var(--gold-bright)]">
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
                    <p className="font-mono-tech text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                      {copy.configMetal}
                    </p>
                    <div className="mt-1 grid grid-cols-2 gap-1.5">
                      {CASE_METALS.map((m) => {
                        const active = config.caseMetalId === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, caseMetalId: m.id }))}
                            className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition ${
                              active
                                ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                                : 'border-[var(--border)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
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
                    <p className="font-mono-tech text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                      {copy.configDial}
                    </p>
                    <div className="mt-1 grid grid-cols-2 gap-1.5">
                      {DIAL_FINISHES.map((d) => {
                        const active = config.dialFinishId === d.id;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, dialFinishId: d.id }))}
                            className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition ${
                              active
                                ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                                : 'border-[var(--border)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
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
                    <p className="font-mono-tech text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                      {copy.configStrap}
                    </p>
                    <div className="mt-1 grid grid-cols-2 gap-1.5">
                      {STRAP_OPTIONS.map((s) => {
                        const active = config.strapId === s.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, strapId: s.id }))}
                            className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition ${
                              active
                                ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                                : 'border-[var(--border)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <span
                              className="h-3 w-3 shrink-0 rounded-sm border border-white/20"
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

                  {/* 5. Live 3D Caseback Laser Engraving + Serial */}
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="engraving-input"
                        className="font-mono-tech text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]"
                      >
                        {copy.configEngraving}
                      </label>
                      <button
                        type="button"
                        onClick={() => handleSelectCamera('caseback')}
                        className="font-mono-tech text-[10px] font-semibold text-[var(--gold)] hover:underline"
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
                      className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 font-mono-tech text-xs font-semibold tracking-wider text-[var(--ink)] uppercase outline-none focus:border-[var(--gold)]"
                    />
                    <div className="mt-1.5 flex items-center justify-between font-mono-tech text-[10px] text-[var(--muted)]">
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
                        className="text-[var(--gold)] hover:underline"
                      >
                        {copy.regenerateSerial}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Primary Boutique CTAs */}
                <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="save-vault-btn"
                      onClick={handleSaveToVault}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2.5 py-2 font-mono-tech text-[11px] font-semibold text-[var(--ink)] transition hover:border-[var(--gold)] hover:text-[var(--gold)]"
                    >
                      <VaultIcon className="h-3.5 w-3.5" />
                      <span>{vaultSavedToast ? copy.savedNotice : copy.saveToVault}</span>
                    </button>

                    <button
                      type="button"
                      data-testid="open-cert-btn"
                      onClick={() => setCertModalOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2.5 py-2 font-mono-tech text-[11px] font-semibold text-[var(--ink)] transition hover:border-[var(--gold)] hover:text-[var(--gold)]"
                    >
                      <DocumentIcon className="h-3.5 w-3.5" />
                      <span>{copy.openCertificate}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    data-testid="open-checkout-btn"
                    onClick={() => setCheckoutModalOpen(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--gold)] px-4 py-2.5 font-mono-tech text-xs font-bold tracking-wider text-[#08090c] uppercase shadow-lg transition hover:bg-[var(--gold-bright)]"
                  >
                    <QrIcon className="h-4 w-4" />
                    <span>{copy.acquireVietQr}</span>
                  </button>

                  <p className="text-center font-mono-tech text-[10px] text-[var(--muted)]">
                    {copy.enterpriseLicenseTag}
                  </p>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* SECTION 2: COSC CHRONOMETER & 72-HOUR BARREL TORQUE PHYSICS LAB */}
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

        {/* SECTION 3: FLAGSHIP CALIBRE SPECIFICATIONS & PERSISTENT COLLECTOR VAULT */}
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
      </main>

      {/* Footer */}
      <footer className="no-print border-t border-[var(--border)] bg-[var(--bg)] py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-center sm:flex-row sm:px-6 sm:text-left lg:px-8">
          <div className="flex items-center gap-2">
            <CrestIcon className="h-6 w-6 text-[var(--gold)]" />
            <span className="font-serif-luxury text-lg font-semibold tracking-widest text-[var(--ink)]">
              CHRONOS GENÈVE
            </span>
          </div>
          <p className="font-mono-tech text-[11px] text-[var(--muted)]">{copy.footerTagline}</p>
        </div>
      </footer>

      {/* Printable A4 COSC Authenticity Certificate Modal */}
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

      {/* Live MBBank VietQR Acquisition & Commercial License Checkout Modal */}
      <CheckoutModal
        open={checkoutModalOpen}
        onClose={() => setCheckoutModalOpen(false)}
        config={config}
        currency={currency}
        copy={copy}
      />
    </div>
  );
}

export default App;
