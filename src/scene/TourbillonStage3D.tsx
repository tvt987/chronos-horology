import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import {
  clampFrameDelta,
  frameDamping,
  shouldRunRafLoop,
  subscribeReducedMotion,
} from '../utils/studioMotion';
import { ClientPerfTelemetryGuard } from '../utils/clientPerfTelemetryGuard';
import {
  getCalibreById,
  getCaseMetalById,
  getDialFinishById,
  getStrapById,
} from '../data/horologyCatalog';
import { computeMovementAngles } from '../engines/horologyEngine';
import type { AtelierPhaseId } from '../engines/atelierActivityDirector';
import {
  advanceHorologyTour,
  createInitialHorologyTourState,
  jumpToHorologyTourStop,
  sampleHorologyTourCameraInto,
  startHorologyTour,
  stopHorologyTour,
  type HorologyTourState,
} from '../engines/horologyTourEngine';
import type { BenchHairspringMaterial } from '../engines/watchmakerBenchEngine';
import type {
  CameraPresetId,
  ThemeMode,
  TimeWarpSpeed,
  WatchConfiguration,
} from '../types/horology';
import { createCasebackTexture } from './casebackTexture';
import { createGenevaWatchmakerBenchAssembly } from './genevaSalonBench3D';
import { createGenevaSalonCoveDome } from './horologyShaders';
import { createLivingWatchmakerAssembly } from './livingWatchmakerActor';
import type { HorseshoeMagnetAssembly } from './magnetLab3D';
import { buildTourbillonWatchRig, countGeometryTris } from './tourbillonSceneBuilder';
import { buildWatchAtelierEnvironment } from './watchEnvironment';

export type InteractiveTargetId = 'crown' | 'pusher-top' | 'pusher-bottom' | 'magnet';
export type RenderTier = 'high-gpu' | 'balanced-swiftshader';

export interface TvtStageMetrics {
  mode: 'threejs';
  sceneHasEnvironment: boolean;
  totalTriangles: number;
  drawCalls: number;
  activeCustomShaders: number;
  pbrTextureCount: number;
  hasShadows: boolean;
  hasRaycast: boolean;
  renderTier: RenderTier;
  fpsRolling: number;
  frameMsAvg: number;
  warmupFramesSkipped: number;
  heroLineOfSightRatio: number;
  heroLineOfSightClear: boolean;
  paused: boolean;
  disposed: boolean;
}

declare global {
  interface Window {
    __TVT_STAGE_METRICS__?: TvtStageMetrics;
  }
}

export interface StageHoverInfo {
  target: InteractiveTargetId;
  x: number;
  y: number;
}

export interface ProjectedAnchor2D {
  x: number;
  y: number;
}

interface TourbillonStage3DProps {
  config: WatchConfiguration;
  cameraPreset: CameraPresetId;
  explodeProgress: number;
  lumeNight: boolean;
  daylightSalon?: boolean;
  timeWarp: TimeWarpSpeed;
  powerReserveHours: number;
  chronoElapsedMs: number;
  windPulseCount: number;
  pusherTopPulseCount: number;
  pusherBottomPulseCount: number;
  theme: ThemeMode;
  focusedLayer?: number | null;
  magnetLabActive?: boolean;
  magnetDistanceCm?: number;
  hairspringMaterial?: BenchHairspringMaterial;
  magneticFluxGauss?: number;
  magneticSpasmIntensity?: number;
  isMagnetized?: boolean;
  mainspringCoilTightness?: number;
  atelierPhase?: AtelierPhaseId;
  tourActive?: boolean;
  tourStopIndex?: number;
  tourJumpSeq?: number;
  movementPaused?: boolean;
  resetSignal?: number;
  zoomScale?: number;
  onZoomScaleChange?: (nextZoom: number) => void;
  onTourStopChange?: (stopIndex: number) => void;
  onUserInterruptTour?: () => void;
  fpsTextRef?: RefObject<HTMLSpanElement | null>;
  postRenderHookRef?: RefObject<(() => void) | null>;
  onDirectCrownWind?: (turns: number) => void;
  onDirectPusherTop?: () => void;
  onDirectPusherBottom?: () => void;
  onMagnetDistanceChange?: (distanceCm: number) => void;
  onHoverTargetChange?: (hover: StageHoverInfo | null) => void;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  onTourbillonAnchorUpdate?: (anchor: ProjectedAnchor2D) => void;
  onGravityTiltChange?: (tiltDeg: number) => void;
}

interface CameraTargetState {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; look: [number, number, number] }
> = {
  hero: { pos: [2.18, 1.52, 11.25], look: [0, -0.04, -0.35] },
  tourbillon: { pos: [0.35, -0.82, 3.25], look: [0, -0.78, 0.06] },
  crown: { pos: [6.25, 0.35, 3.15], look: [0.25, -0.15, -0.1] },
  caseback: { pos: [-0.85, 0.18, -8.35], look: [0, 0, -0.28] },
  exploded: { pos: [7.55, 3.05, 8.25], look: [0, 0.12, 0.35] },
  lume: { pos: [1.18, 1.02, 11.05], look: [0, -0.02, -0.28] },
  flatlay: { pos: [0, 0.36, 10.95], look: [0, -0.04, -0.15] },
};

const MAGNET_LAB_CAMERA: { pos: [number, number, number]; look: [number, number, number] } = {
  pos: [-0.42, 1.16, 12.45],
  look: [-0.52, -0.04, -0.18],
};

const SOFTWARE_GPU_RE =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;
const INTEGRATED_GPU_RE =
  /intel|iris|uhd|vega|radeon\s+graphics|apple\s+m/i;

interface GpuHardwareProfile {
  isSoftware: boolean;
  maxDpr: number;
}

let cachedGpuProfile: GpuHardwareProfile | null = null;

function classifyGlStrings(rendererStr: string, vendorStr: string): GpuHardwareProfile {
  const combined = `${rendererStr} ${vendorStr}`;
  if (SOFTWARE_GPU_RE.test(combined)) {
    return { isSoftware: true, maxDpr: 0.85 };
  }
  if (INTEGRATED_GPU_RE.test(combined)) {
    return { isSoftware: false, maxDpr: 1.25 };
  }
  return { isSoftware: false, maxDpr: 1.5 };
}

function probeGpuProfile(): GpuHardwareProfile {
  if (cachedGpuProfile) return cachedGpuProfile;
  if (typeof document === 'undefined') {
    return { isSoftware: true, maxDpr: 0.85 };
  }
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const gl =
      (probe.getContext('webgl2', { powerPreference: 'high-performance' }) as
        | WebGL2RenderingContext
        | null) ??
      (probe.getContext('webgl', { powerPreference: 'high-performance' }) as
        | WebGLRenderingContext
        | null);
    if (!gl) {
      cachedGpuProfile = { isSoftware: true, maxDpr: 0.85 };
      return cachedGpuProfile;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(gl.getParameter(gl.RENDERER) ?? '');
    const vendorStr = ext
      ? String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) ?? '')
      : String(gl.getParameter(gl.VENDOR) ?? '');
    cachedGpuProfile = classifyGlStrings(rendererStr, vendorStr);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return cachedGpuProfile;
  } catch {
    cachedGpuProfile = { isSoftware: false, maxDpr: 1.25 };
    return cachedGpuProfile;
  }
}

const PBR_TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'bumpMap',
  'emissiveMap',
  'aoMap',
] as const;

const DPR_STEPS = [1.5, 1.25, 1.0, 0.85] as const;

export const TourbillonStage3D = memo(function TourbillonStage3D({
  config,
  cameraPreset,
  explodeProgress,
  lumeNight,
  daylightSalon = false,
  timeWarp,
  powerReserveHours,
  chronoElapsedMs,
  windPulseCount,
  pusherTopPulseCount,
  pusherBottomPulseCount,
  theme,
  focusedLayer = null,
  magnetLabActive = false,
  magnetDistanceCm = 8.0,
  hairspringMaterial = 'nivarox-steel',
  magneticFluxGauss = 0,
  magneticSpasmIntensity = 0,
  isMagnetized = false,
  mainspringCoilTightness = 0.85,
  atelierPhase = 'loupe-inspect',
  tourActive = false,
  tourStopIndex = 0,
  tourJumpSeq = 0,
  movementPaused = false,
  resetSignal = 0,
  zoomScale = 1.0,
  onZoomScaleChange,
  onTourStopChange,
  onUserInterruptTour,
  fpsTextRef,
  postRenderHookRef,
  onDirectCrownWind,
  onDirectPusherTop,
  onDirectPusherBottom,
  onMagnetDistanceChange,
  onHoverTargetChange,
  onCanvasReady,
  onTourbillonAnchorUpdate,
  onGravityTiltChange,
}: TourbillonStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  const livePropsRef = useRef({
    config,
    cameraPreset,
    explodeProgress,
    lumeNight,
    daylightSalon,
    timeWarp,
    powerReserveHours,
    chronoElapsedMs,
    theme,
    focusedLayer,
    magnetLabActive,
    magnetDistanceCm,
    hairspringMaterial,
    magneticFluxGauss,
    magneticSpasmIntensity,
    isMagnetized,
    mainspringCoilTightness,
    atelierPhase,
    tourActive,
    tourStopIndex,
    movementPaused,
    zoomScale,
    onZoomScaleChange,
    onTourStopChange,
    onUserInterruptTour,
    postRenderHookRef,
    onDirectCrownWind,
    onDirectPusherTop,
    onDirectPusherBottom,
    onMagnetDistanceChange,
    onHoverTargetChange,
    onCanvasReady,
    onTourbillonAnchorUpdate,
    onGravityTiltChange,
  });
  livePropsRef.current = {
    config,
    cameraPreset,
    explodeProgress,
    lumeNight,
    daylightSalon,
    timeWarp,
    powerReserveHours,
    chronoElapsedMs,
    theme,
    focusedLayer,
    magnetLabActive,
    magnetDistanceCm,
    hairspringMaterial,
    magneticFluxGauss,
    magneticSpasmIntensity,
    isMagnetized,
    mainspringCoilTightness,
    atelierPhase,
    tourActive,
    tourStopIndex,
    movementPaused,
    zoomScale,
    onZoomScaleChange,
    onTourStopChange,
    onUserInterruptTour,
    postRenderHookRef,
    onDirectCrownWind,
    onDirectPusherTop,
    onDirectPusherBottom,
    onMagnetDistanceChange,
    onHoverTargetChange,
    onCanvasReady,
    onTourbillonAnchorUpdate,
    onGravityTiltChange,
  };

  const reducedMotionRef = useRef(false);
  useEffect(() => {
    return subscribeReducedMotion((reduced) => {
      reducedMotionRef.current = reduced;
    });
  }, []);

  const pulseStateRef = useRef({
    windVelocity: 0,
    windingBoostRad: 0,
    topPusherDepress: 0,
    bottomPusherDepress: 0,
    columnWheelStep: 0,
  });

  useEffect(() => {
    if (windPulseCount > 0) {
      pulseStateRef.current.windVelocity = 11.5;
    }
  }, [windPulseCount]);

  useEffect(() => {
    if (pusherTopPulseCount > 0) {
      pulseStateRef.current.topPusherDepress = 1.0;
      pulseStateRef.current.columnWheelStep += Math.PI / 4;
    }
  }, [pusherTopPulseCount]);

  useEffect(() => {
    if (pusherBottomPulseCount > 0) {
      pulseStateRef.current.bottomPusherDepress = 1.0;
    }
  }, [pusherBottomPulseCount]);

  const sceneUpdaterRef = useRef<{
    applyAppearance: (
      cfg: WatchConfiguration,
      isLume: boolean,
      isDaylight: boolean,
      currentTheme: ThemeMode,
    ) => void;
    setCameraGoal: (preset: CameraPresetId, isMagnetLab?: boolean) => void;
    syncTourState: (active: boolean, stopIndex: number) => void;
    ensureMagnetAssembly: () => void;
    setPausedState: (paused: boolean) => void;
    scheduleShadowRebake: () => void;
  } | null>(null);

  useEffect(() => {
    sceneUpdaterRef.current?.applyAppearance(config, lumeNight, daylightSalon, theme);
  }, [config, lumeNight, daylightSalon, theme]);

  useEffect(() => {
    if (!tourActive) {
      sceneUpdaterRef.current?.setCameraGoal(cameraPreset, magnetLabActive);
    }
  }, [cameraPreset, magnetLabActive, resetSignal, tourActive]);

  useEffect(() => {
    sceneUpdaterRef.current?.syncTourState(tourActive, tourStopIndex);
  }, [tourActive, tourStopIndex, tourJumpSeq]);

  useEffect(() => {
    if (magnetLabActive) {
      sceneUpdaterRef.current?.ensureMagnetAssembly();
    }
  }, [magnetLabActive]);

  useEffect(() => {
    sceneUpdaterRef.current?.setPausedState(movementPaused);
  }, [movementPaused]);

  useEffect(() => {
    sceneUpdaterRef.current?.scheduleShadowRebake();
  }, [explodeProgress, magnetLabActive]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const probed = probeGpuProfile();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !probed.isSoftware,
        alpha: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglError(true);
      return;
    }

    const gl = renderer.getContext();
    let gpuProfile = probed;
    try {
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      const rStr = ext
        ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '')
        : String(gl?.getParameter(gl.RENDERER) ?? '');
      const vStr = ext
        ? String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) ?? '')
        : String(gl?.getParameter(gl.VENDOR) ?? '');
      gpuProfile = classifyGlStrings(rStr, vStr);
    } catch {
      // Keep probed profile
    }
    const isSoftware = gpuProfile.isSoftware;
    const maxHardwareDpr = gpuProfile.maxDpr;
    const renderTier: RenderTier = isSoftware ? 'balanced-swiftshader' : 'high-gpu';
    const gl2 =
      typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext
        ? gl
        : null;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = isSoftware ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.replaceChildren(renderer.domElement);
    livePropsRef.current.onCanvasReady?.(renderer.domElement);

    const telemetryGuard = new ClientPerfTelemetryGuard({
      skipFirstN: 4,
      windowSize: 16,
      domUpdateStride: 2,
      tierLabel: isSoftware ? 'SW' : 'GPU',
    });
    if (fpsTextRef?.current) {
      telemetryGuard.bindElement(fpsTextRef.current);
    }

    const scene = new THREE.Scene();
    const envMap = buildWatchAtelierEnvironment(renderer, isSoftware);
    scene.environment = envMap;

    const coveDome = createGenevaSalonCoveDome();
    scene.add(coveDome.mesh);

    const benchAssembly = createGenevaWatchmakerBenchAssembly(isSoftware);
    scene.add(benchAssembly.group);

    let magnetAssembly: HorseshoeMagnetAssembly | null = null;
    let magnetLoading = false;

    const livingWatchmaker = createLivingWatchmakerAssembly(isSoftware);
    scene.add(livingWatchmaker.group);

    const camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || 960) / (container.clientHeight || 600),
      0.1,
      100,
    );
    const initialCam = CAMERA_PRESETS[livePropsRef.current.cameraPreset];
    camera.position.set(...initialCam.pos);
    camera.lookAt(...initialCam.look);

    const hemiLight = new THREE.HemisphereLight(0xfff6e5, 0x1e2f26, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff3de, 2.35);
    keyLight.position.set(4.2, 6.4, 5.8);
    keyLight.castShadow = true;
    const shadowSize = isSoftware ? 512 : 1024;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.near = 1.0;
    keyLight.shadow.camera.far = 18.0;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 4.6;
    keyLight.shadow.camera.bottom = -4.6;
    keyLight.shadow.bias = -0.0006;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 1.12);
    fillLight.position.set(-5.2, 3.1, 4.4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffd29d, 1.38);
    rimLight.position.set(2.2, 2.4, -5.8);
    scene.add(rimLight);

    const rig = buildTourbillonWatchRig(scene, isSoftware);

    let isMountedReady = false;
    let isDisposed = false;
    let shadowDebounceTimer = 0;
    let losDirty = true;

    const markShadowsNeedsUpdate = () => {
      renderer.shadowMap.needsUpdate = true;
      losDirty = true;
      if (isMountedReady) {
        telemetryGuard.skipNextFrames(1);
      }
    };

    const scheduleShadowRebake = () => {
      losDirty = true;
      if (!isMountedReady) return;
      if (shadowDebounceTimer !== 0) {
        window.clearTimeout(shadowDebounceTimer);
      }
      shadowDebounceTimer = window.setTimeout(() => {
        shadowDebounceTimer = 0;
        markShadowsNeedsUpdate();
      }, 180);
    };

    let casebackTexture: THREE.CanvasTexture | null = null;
    let lastCasebackKey = '';
    let casebackDebounceTimer = 0;

    const rebuildCasebackNow = (cfg: WatchConfiguration) => {
      const calibre = getCalibreById(cfg.calibreId);
      const metal = getCaseMetalById(cfg.caseMetalId);
      const nextKey = `${calibre.code}|${metal.hex}|${cfg.engraving}|${cfg.serialNumber}|${Boolean(metal.isForgedCarbon)}`;
      if (nextKey === lastCasebackKey && casebackTexture !== null) return;
      lastCasebackKey = nextKey;

      const prevTex = casebackTexture;
      casebackTexture = createCasebackTexture({
        calibreCode: calibre.code,
        jewels: calibre.jewels,
        waterResistanceM: calibre.waterResistanceM,
        metalHex: metal.hex,
        engraving: cfg.engraving,
        serialNumber: cfg.serialNumber,
        isDarkMetal: Boolean(metal.isForgedCarbon),
        isSoftware,
      });
      const hadMap = Boolean(rig.casebackMat.map);
      rig.casebackMat.map = casebackTexture;
      if (!hadMap) {
        rig.casebackMat.needsUpdate = true;
      }
      prevTex?.dispose();
    };

    // 1x1 neutral white DataTexture pre-bound to case/bezel PBR materials so switching
    // Rose Gold <-> Forged Carbon NEVER triggers a synchronous GLSL shader recompile!
    const neutralWhiteTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    neutralWhiteTex.colorSpace = THREE.SRGBColorSpace;
    neutralWhiteTex.needsUpdate = true;
    rig.caseMetalMat.map = neutralWhiteTex;
    rig.caseMetalMat.needsUpdate = true;
    rig.bezelMetalMat.map = neutralWhiteTex;
    rig.bezelMetalMat.needsUpdate = true;
    rig.strapMainMat.bumpMap = rig.leatherBumpTex;

    let cachedDial = getDialFinishById(livePropsRef.current.config.dialFinishId);
    let cachedIsBracelet = getStrapById(livePropsRef.current.config.strapId).style === 'bracelet';
    let cachedCalibre = getCalibreById(livePropsRef.current.config.calibreId);

    const applyAppearance = (
      cfg: WatchConfiguration,
      isLume: boolean,
      isDaylight: boolean,
      currentTheme: ThemeMode,
    ) => {
      const calibre = getCalibreById(cfg.calibreId);
      const metal = getCaseMetalById(cfg.caseMetalId);
      const dial = getDialFinishById(cfg.dialFinishId);
      const strap = getStrapById(cfg.strapId);
      cachedCalibre = calibre;
      cachedDial = dial;
      cachedIsBracelet = strap.style === 'bracelet';

      const nextCaseMap = metal.isForgedCarbon ? rig.forgedCarbonTex : neutralWhiteTex;
      rig.caseMetalMat.color.set(metal.hex);
      rig.caseMetalMat.metalness = metal.metalness;
      rig.caseMetalMat.roughness = metal.roughness;
      if (rig.caseMetalMat.map !== nextCaseMap) {
        rig.caseMetalMat.map = nextCaseMap;
      }

      rig.bezelMetalMat.color.set(metal.bezelHex);
      rig.bezelMetalMat.metalness = metal.metalness;
      rig.bezelMetalMat.roughness = Math.max(0.12, metal.roughness - 0.03);
      if (rig.bezelMetalMat.map !== nextCaseMap) {
        rig.bezelMetalMat.map = nextCaseMap;
      }

      rig.plateMat.color.set(dial.plateHex);
      rig.dialAccentMat.color.set(dial.accentHex);

      rig.cotesShader.setAppearance({
        bridgeHex: dial.bridgeHex,
        accentHex: dial.accentHex,
        lumeNight: isLume,
        daylightSalon: isDaylight,
      });
      rig.sapphireShader.setLighting(isLume, isDaylight);
      rig.lumeShader.update({
        lumeHex: dial.lumeHex,
        lumeNight: isLume,
        timeSec: 0,
      });

      rig.bridgeScrewsInstanced.material = dial.bluedScrews
        ? rig.bluedScrewMat
        : rig.titaniumScrewMat;

      rig.perpetualDiscGroup.visible = calibre.hasPerpetualCalendar;
      rig.rattrapanteHandPivot.visible = calibre.hasSplitChronograph;

      const isBracelet = strap.style === 'bracelet';
      rig.strapMainMat.color.set(isBracelet ? metal.hex : strap.hex);
      rig.strapMainMat.metalness = isBracelet ? 0.92 : strap.style === 'rubber' ? 0.12 : 0.06;
      rig.strapMainMat.roughness = isBracelet
        ? 0.25
        : strap.style === 'alcantara'
          ? 0.92
          : strap.style === 'rubber'
            ? 0.58
            : 0.72;
      rig.strapMainMat.bumpScale = strap.style === 'alligator' ? 0.03 : 0.0;

      rig.strapStitchMat.color.set(strap.stitchHex);
      rig.strapStitchesInstanced.visible = !isBracelet;
      rig.braceletMidLinksInstanced.visible = isBracelet;

      if (!isMountedReady) {
        rebuildCasebackNow(cfg);
      } else {
        const nextKey = `${calibre.code}|${metal.hex}|${cfg.engraving}|${cfg.serialNumber}|${Boolean(metal.isForgedCarbon)}`;
        if (nextKey !== lastCasebackKey) {
          if (casebackDebounceTimer !== 0) {
            window.clearTimeout(casebackDebounceTimer);
          }
          casebackDebounceTimer = window.setTimeout(() => {
            casebackDebounceTimer = 0;
            rebuildCasebackNow(livePropsRef.current.config);
          }, 150);
        }
      }

      if (isLume) {
        coveDome.setAtmosphere('lume');
        rig.rubyJewelMat.emissiveIntensity = 1.65;
        hemiLight.intensity = 0.14;
        keyLight.intensity = 0.34;
        fillLight.intensity = 0.26;
        rimLight.intensity = 0.85;
        renderer.toneMappingExposure = 1.06;
      } else if (isDaylight) {
        coveDome.setAtmosphere('daylight');
        rig.rubyJewelMat.emissiveIntensity = 0.38;
        hemiLight.intensity = 1.18;
        keyLight.intensity = 2.85;
        fillLight.intensity = 1.55;
        rimLight.intensity = 1.65;
        renderer.toneMappingExposure = 1.28;
      } else {
        coveDome.setAtmosphere(currentTheme === 'dark' ? 'nocturne' : 'salon');
        rig.rubyJewelMat.emissiveIntensity = 0.45;
        hemiLight.intensity = currentTheme === 'light' ? 0.74 : 0.62;
        keyLight.intensity = currentTheme === 'light' ? 2.42 : 2.22;
        fillLight.intensity = 1.18;
        rimLight.intensity = 1.45;
        renderer.toneMappingExposure = currentTheme === 'light' ? 1.2 : 1.14;
      }
    };

    const camGoal: CameraTargetState = {
      pos: new THREE.Vector3(...initialCam.pos),
      look: new THREE.Vector3(...initialCam.look),
    };
    const camCurrentLook = new THREE.Vector3(...initialCam.look);
    const camDesiredPos = new THREE.Vector3();

    const setCameraGoal = (preset: CameraPresetId, isMagnetLab = false) => {
      const target = isMagnetLab ? MAGNET_LAB_CAMERA : CAMERA_PRESETS[preset];
      camGoal.pos.set(...target.pos);
      camGoal.look.set(...target.look);
      if (isSoftware && isMountedReady) {
        camera.position.lerp(camGoal.pos, 0.65);
        camCurrentLook.lerp(camGoal.look, 0.65);
      }
      losDirty = true;
    };

    const setPausedState = (paused: boolean) => {
      telemetryGuard.setPaused(paused);
    };

    let tourSimState: HorologyTourState = createInitialHorologyTourState({
      active: livePropsRef.current.tourActive,
      stopIndex: livePropsRef.current.tourStopIndex,
    });
    const tourSamplePos = { x: initialCam.pos[0], y: initialCam.pos[1], z: initialCam.pos[2] };
    const tourSampleLook = { x: initialCam.look[0], y: initialCam.look[1], z: initialCam.look[2] };

    const losExternalObstacles: THREE.Object3D[] = [benchAssembly.group];

    const ensureMagnetAssembly = () => {
      if (magnetAssembly !== null || magnetLoading || isDisposed) return;
      magnetLoading = true;
      void import('./magnetLab3D')
        .then(({ createHorseshoeMagnetAssembly }) => {
          magnetLoading = false;
          if (isDisposed || magnetAssembly !== null) return;
          magnetAssembly = createHorseshoeMagnetAssembly();
          scene.add(magnetAssembly.group);
          losExternalObstacles.push(magnetAssembly.group);
          scheduleShadowRebake();
        })
        .catch(() => {
          magnetLoading = false;
        });
    };

    const syncTourState = (active: boolean, stopIndex: number) => {
      if (!active) {
        tourSimState = stopHorologyTour(tourSimState);
        return;
      }
      if (!tourSimState.active) {
        tourSimState = startHorologyTour(tourSimState, stopIndex);
      } else if (tourSimState.stopIndex !== stopIndex) {
        tourSimState = jumpToHorologyTourStop(tourSimState, stopIndex);
      }
      const snap = sampleHorologyTourCameraInto(
        tourSimState,
        tourSamplePos,
        tourSampleLook,
        reducedMotionRef.current,
      );
      camGoal.pos.set(tourSamplePos.x, tourSamplePos.y, tourSamplePos.z);
      camGoal.look.set(tourSampleLook.x, tourSampleLook.y, tourSampleLook.z);
      if (isSoftware && isMountedReady && snap.blendAlpha >= 0.99) {
        camera.position.lerp(camGoal.pos, 0.72);
        camCurrentLook.lerp(camGoal.look, 0.72);
      }
      losDirty = true;
    };

    sceneUpdaterRef.current = {
      applyAppearance,
      setCameraGoal,
      syncTourState,
      ensureMagnetAssembly,
      setPausedState,
      scheduleShadowRebake,
    };

    applyAppearance(
      livePropsRef.current.config,
      livePropsRef.current.lumeNight,
      livePropsRef.current.daylightSalon,
      livePropsRef.current.theme,
    );
    if (livePropsRef.current.magnetLabActive) {
      ensureMagnetAssembly();
      setCameraGoal(livePropsRef.current.cameraPreset, true);
    }

    // Fast 5-Ray Hero Line-of-Sight Verifier against external bench/magnet obstacles only
    const losRaycaster = new THREE.Raycaster();
    const losHeroCenter = new THREE.Vector3(0, -0.05, 0);
    const losRight = new THREE.Vector3();
    const losUp = new THREE.Vector3();
    const losTarget = new THREE.Vector3();
    const losDir = new THREE.Vector3();
    let cachedLos = { ratio: 1, clear: true };

    const evaluateHeroLineOfSight = (): { ratio: number; clear: boolean } => {
      if (!losDirty) return cachedLos;
      losDirty = false;
      camera.updateMatrixWorld(false);
      benchAssembly.group.updateMatrixWorld(false);
      if (magnetAssembly && magnetAssembly.group.visible) {
        magnetAssembly.group.updateMatrixWorld(false);
      }
      losRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      losUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
      const R = 1.55;
      const offsets: Array<[number, number]> = [
        [0, 0],
        [0.35 * R, 0],
        [-0.35 * R, 0],
        [0, 0.35 * R],
        [0, -0.35 * R],
      ];

      let clearHits = 0;
      for (let i = 0; i < offsets.length; i += 1) {
        const [ox, oy] = offsets[i];
        losTarget
          .copy(losHeroCenter)
          .addScaledVector(losRight, ox)
          .addScaledVector(losUp, oy);
        losDir.subVectors(losTarget, camera.position);
        const dist = losDir.length();
        if (dist <= 0.6) {
          clearHits += 1;
          continue;
        }
        losDir.divideScalar(dist);
        losRaycaster.set(camera.position, losDir);
        losRaycaster.far = Math.max(0.1, dist - 0.45);
        const hits = losRaycaster.intersectObjects(losExternalObstacles, true);

        let blocked = false;
        for (let k = 0; k < hits.length; k += 1) {
          const obj = hits[k].object;
          if (!obj.visible) continue;
          const mat = (obj as THREE.Mesh).material;
          if (mat && !Array.isArray(mat) && (!mat.visible || (mat.transparent && mat.opacity < 0.5))) {
            continue;
          }
          blocked = true;
          break;
        }
        if (!blocked) clearHits += 1;
      }

      const ratio = clearHits / 5;
      cachedLos = { ratio, clear: clearHits >= 4 };
      return cachedLos;
    };

    // Pre-scan static shader & texture inventory once so telemetry never traverses 80 meshes every 6 frames
    const computeStaticSceneInventory = () => {
      const uniqueShaders = new Set<string>();
      const uniqueTextures = new Set<string>();
      let walkedTris = 0;
      let hasShadowCaster = false;

      if (scene.environment instanceof THREE.Texture) {
        uniqueTextures.add(scene.environment.uuid);
      }
      uniqueTextures.add(rig.forgedCarbonTex.uuid);
      if (casebackTexture) {
        uniqueTextures.add(casebackTexture.uuid);
      }

      scene.traverse((obj) => {
        if (obj instanceof THREE.Light && obj.castShadow) {
          hasShadowCaster = true;
        }
        if (obj instanceof THREE.Mesh) {
          if (obj.castShadow || obj.receiveShadow) hasShadowCaster = true;
          if (obj.visible) {
            const gTris = countGeometryTris(obj.geometry);
            walkedTris += obj instanceof THREE.InstancedMesh ? gTris * obj.count : gTris;
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat) continue;
            if (mat instanceof THREE.ShaderMaterial || Boolean(mat.userData?.tvtCustomShader)) {
              uniqueShaders.add(
                typeof mat.userData?.tvtCustomShader === 'string'
                  ? mat.userData.tvtCustomShader
                  : mat.uuid,
              );
            }
            const rec = mat as unknown as Record<string, unknown>;
            for (const slot of PBR_TEXTURE_SLOTS) {
              const t = rec[slot];
              if (t instanceof THREE.Texture) uniqueTextures.add(t.uuid);
            }
          }
        }
      });

      return {
        shaderCount: uniqueShaders.size,
        textureCount: uniqueTextures.size,
        walkedTris,
        hasShadowCaster,
      };
    };

    const staticInventory = computeStaticSceneInventory();

    const publishRuntimeTelemetry = (forceDisposed = false) => {
      const snap = telemetryGuard.getSnapshot();
      if (!forceDisposed && snap.sampleCount < 1) return;

      const los = forceDisposed ? { ratio: 1, clear: true } : evaluateHeroLineOfSight();
      const infoTris = renderer.info.render.triangles;
      const infoCalls = renderer.info.render.calls;

      if (typeof window !== 'undefined') {
        window.__TVT_STAGE_METRICS__ = {
          mode: 'threejs',
          sceneHasEnvironment: scene.environment !== null,
          totalTriangles: infoTris > 0 ? infoTris : staticInventory.walkedTris,
          drawCalls: infoCalls,
          activeCustomShaders: staticInventory.shaderCount,
          pbrTextureCount: staticInventory.textureCount,
          hasShadows: renderer.shadowMap.enabled && staticInventory.hasShadowCaster,
          hasRaycast: true,
          renderTier,
          fpsRolling: snap.displayedFps,
          frameMsAvg: snap.displayedMs,
          warmupFramesSkipped: snap.warmupFramesSkipped,
          heroLineOfSightRatio: los.ratio,
          heroLineOfSightClear: los.clear,
          paused: snap.paused,
          disposed: forceDisposed,
        };
      }
    };

    // Cached canvas bounds (updated ONLY in ResizeObserver + passive scroll/resize — NEVER in pointermove)
    let cachedRect = { left: 0, top: 0, width: 960, height: 600 };
    const refreshCachedRect = () => {
      const r = renderer.domElement.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        cachedRect = { left: r.left, top: r.top, width: r.width, height: r.height };
      }
    };

    // Direct 3D Raycast + Orbit + Modifier-Gated Wheel Zoom
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const watchHitMeshes: THREE.Object3D[] = [rig.crownHitMesh, ...rig.pusherHitMeshes];

    type DragMode = 'none' | 'orbit' | 'crown' | 'magnet' | 'pusher-top' | 'pusher-bottom';
    let dragMode: DragMode = 'none';
    let hoveredTarget: InteractiveTargetId | null = null;
    let lastHoverRayMs = 0;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let crownDragAccumPx = 0;
    let crownWoundDuringDrag = false;
    let orbitTargetYaw = 0;
    let orbitTargetPitch = 0;
    let orbitYaw = 0;
    let orbitPitch = 0;

    const raycastInteractive = (clientX: number, clientY: number): InteractiveTargetId | null => {
      if (cachedRect.width <= 0 || cachedRect.height <= 0) return null;
      pointerNdc.x = ((clientX - cachedRect.left) / cachedRect.width) * 2 - 1;
      pointerNdc.y = -((clientY - cachedRect.top) / cachedRect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const targets =
        livePropsRef.current.magnetLabActive && magnetAssembly !== null
          ? [magnetAssembly.hitMesh, ...watchHitMeshes]
          : watchHitMeshes;
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length === 0) return null;
      return (hits[0].object.userData.interactiveId as InteractiveTargetId | undefined) ?? null;
    };

    const updateCursor = (target: InteractiveTargetId | null, activeDrag: DragMode) => {
      let nextCursor = 'grab';
      if (activeDrag === 'magnet' || target === 'magnet') {
        nextCursor = 'ew-resize';
      } else if (activeDrag === 'crown' || target === 'crown') {
        nextCursor = 'ns-resize';
      } else if (target === 'pusher-top' || target === 'pusher-bottom') {
        nextCursor = 'pointer';
      } else if (activeDrag === 'orbit') {
        nextCursor = 'grabbing';
      }
      if (renderer.domElement.style.cursor !== nextCursor) {
        renderer.domElement.style.cursor = nextCursor;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      refreshCachedRect();
      downX = e.clientX;
      downY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      crownDragAccumPx = 0;
      crownWoundDuringDrag = false;

      const hit = raycastInteractive(e.clientX, e.clientY);
      if (hit === 'magnet') dragMode = 'magnet';
      else if (hit === 'crown') dragMode = 'crown';
      else if (hit === 'pusher-top') dragMode = 'pusher-top';
      else if (hit === 'pusher-bottom') dragMode = 'pusher-bottom';
      else {
        dragMode = 'orbit';
        if (tourSimState.active) {
          tourSimState = stopHorologyTour(tourSimState);
          livePropsRef.current.onUserInterruptTour?.();
        }
      }

      updateCursor(hit, dragMode);
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      // Skip raycasting 100% while dragging!
      if (dragMode !== 'none') {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;

        if (dragMode === 'orbit') {
          orbitTargetYaw += dx * 0.0085;
          orbitTargetPitch = Math.max(-0.95, Math.min(0.95, orbitTargetPitch + dy * 0.0075));
        } else if (dragMode === 'crown') {
          rig.crownGroup.rotation.x -= dy * 0.065;
          crownDragAccumPx += Math.abs(dy);
          if (crownDragAccumPx >= 18) {
            const turns = Math.floor(crownDragAccumPx / 18);
            crownDragAccumPx -= turns * 18;
            crownWoundDuringDrag = true;
            livePropsRef.current.onDirectCrownWind?.(turns);
          }
        } else if (dragMode === 'magnet') {
          const currentCm = livePropsRef.current.magnetDistanceCm;
          const deltaCm = -dx * 0.055;
          const nextCm = Math.max(0.5, Math.min(15.0, Number((currentCm + deltaCm).toFixed(2))));
          livePropsRef.current.onMagnetDistanceChange?.(nextCm);
        }
        return;
      }

      const nowMs = performance.now();
      if (nowMs - lastHoverRayMs < 55) return;
      lastHoverRayMs = nowMs;

      const hit = raycastInteractive(e.clientX, e.clientY);
      if (hit !== hoveredTarget) {
        hoveredTarget = hit;
        updateCursor(hit, 'none');
        livePropsRef.current.onHoverTargetChange?.(
          hit
            ? {
                target: hit,
                x: Math.round(e.clientX - cachedRect.left),
                y: Math.round(e.clientY - cachedRect.top),
              }
            : null,
        );
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const moveDist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dragMode === 'crown' && !crownWoundDuringDrag && moveDist < 8) {
        livePropsRef.current.onDirectCrownWind?.(1);
      } else if (dragMode === 'pusher-top' && moveDist < 12) {
        livePropsRef.current.onDirectPusherTop?.();
      } else if (dragMode === 'pusher-bottom' && moveDist < 12) {
        livePropsRef.current.onDirectPusherBottom?.();
      }
      dragMode = 'none';
      updateCursor(hoveredTarget, 'none');
      renderer.domElement.releasePointerCapture?.(e.pointerId);
    };

    const onPointerLeave = () => {
      if (dragMode === 'none' && hoveredTarget !== null) {
        hoveredTarget = null;
        updateCursor(null, 'none');
        livePropsRef.current.onHoverTargetChange?.(null);
      }
    };

    const onCanvasWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey || e.altKey)) {
        return;
      }
      e.preventDefault();
      const curZoom = livePropsRef.current.zoomScale ?? 1.0;
      const step = e.deltaY > 0 ? 0.08 : -0.08;
      const nextZoom = Math.max(0.68, Math.min(1.42, Number((curZoom + step).toFixed(2))));
      livePropsRef.current.onZoomScaleChange?.(nextZoom);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('wheel', onCanvasWheel, { passive: false });

    const origSetCamGoal = setCameraGoal;
    sceneUpdaterRef.current.setCameraGoal = (preset, isMagnetLab = false) => {
      orbitTargetYaw = 0;
      orbitTargetPitch = 0;
      origSetCamGoal(preset, isMagnetLab);
    };

    const origSyncTourState = syncTourState;
    sceneUpdaterRef.current.syncTourState = (active, stopIndex) => {
      if (active) {
        orbitTargetYaw = 0;
        orbitTargetPitch = 0;
      }
      origSyncTourState(active, stopIndex);
    };

    // Dirty-guarded resize + smooth hardware adaptive DPR step-down
    let lastW = -1;
    let lastH = -1;
    const nativeInitDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    let currentDpr = Math.min(nativeInitDpr, maxHardwareDpr);
    let lastAppliedDpr = -1;
    let slowHwFrameStreak = 0;
    let swFallbackStreak = 0;
    let effectiveSoftwarePacing = isSoftware;

    const handleResize = () => {
      const w = Math.max(1, Math.floor(container.clientWidth || 960));
      const h = Math.max(1, Math.floor(container.clientHeight || 600));
      const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      currentDpr = Math.min(currentDpr, Math.min(nativeDpr, maxHardwareDpr));
      refreshCachedRect();
      if (w === lastW && h === lastH && currentDpr === lastAppliedDpr) return;
      lastW = w;
      lastH = h;
      lastAppliedDpr = currentDpr;

      const aspect = w / h;
      camera.aspect = aspect;
      camera.fov = aspect < 0.9 ? 52 : 35;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(currentDpr);
      renderer.setSize(w, h, false);
      markShadowsNeedsUpdate();
    };
    handleResize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    ro?.observe(container);
    window.addEventListener('resize', handleResize);

    // Lifecycle + Scroll-Burst GPU Yield + External Modal Pause + Non-Blocking fenceSync + 130ms SwiftShader Pacing
    let isVisible = true;
    let externalPaused = false;
    let rafId = 0;
    let paceTimerId = 0;
    let scrollingUntilMs = 0;
    let activeFence: WebGLSync | null = null;
    let activeFenceCreatedAt = 0;
    let activeFenceDefers = 0;
    let lastTimestamp = performance.now();
    let oscClockSec = 0;
    let simTimeSec = 10 * 3600 + 10 * 60 + 35;
    let smoothExplode = livePropsRef.current.explodeProgress;
    let smoothRetractCradle = 0;
    let smoothCoilTightness = livePropsRef.current.mainspringCoilTightness;
    let lastReportedTilt = -1;
    let lastAnchorReportMs = 0;
    let renderedFramesCount = 0;
    const tourbWorldPos = new THREE.Vector3();
    const layerZPositions = new Float32Array(7);
    const guideRingZs = new Float32Array(4);

    const shouldRunStage = () =>
      !externalPaused && shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden });

    const onScrollActivity = () => {
      scrollingUntilMs = performance.now() + 220;
      refreshCachedRect();
    };
    window.addEventListener('wheel', onScrollActivity, { passive: true });
    window.addEventListener('scroll', onScrollActivity, { passive: true });

    const clearScheduledTick = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (paceTimerId !== 0) {
        window.clearTimeout(paceTimerId);
        paceTimerId = 0;
      }
    };

    const scheduleNextFrame = () => {
      if (isDisposed || rafId !== 0 || paceTimerId !== 0) return;
      if (!shouldRunStage()) return;

      if (effectiveSoftwarePacing) {
        const snap = telemetryGuard.getSnapshot();
        if (snap.sampleCount < 2) {
          rafId = window.requestAnimationFrame(animate);
        } else {
          // Strictly >= 130ms pacing on SwiftShader EVEN DURING HOVER AND DRAG
          paceTimerId = window.setTimeout(() => {
            paceTimerId = 0;
            if (!isDisposed && shouldRunStage()) {
              rafId = window.requestAnimationFrame(animate);
            }
          }, 130);
        }
      } else {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const animate = (now: number) => {
      rafId = 0;
      if (isDisposed || !shouldRunStage()) {
        return;
      }

      const warmedUp = telemetryGuard.getSnapshot().sampleCount >= 2;

      // 220ms scroll-burst GPU yield: skip WebGL render completely during wheel/scroll bursts
      if (warmedUp && now < scrollingUntilMs) {
        lastTimestamp = now;
        scheduleNextFrame();
        return;
      }

      // Non-blocking WebGL2 fenceSync check (defer up to 2 rAFs after warmup frame 2)
      if (gl2 && activeFence !== null && renderedFramesCount >= 2) {
        const fenceAgeMs = now - activeFenceCreatedAt;
        const status = gl2.clientWaitSync(activeFence, gl2.SYNC_FLUSH_COMMANDS_BIT, 0);
        if (status === gl2.TIMEOUT_EXPIRED && activeFenceDefers < 2 && fenceAgeMs < 160) {
          activeFenceDefers += 1;
          scheduleNextFrame();
          return;
        }
        gl2.deleteSync(activeFence);
        activeFence = null;
        activeFenceDefers = 0;
      } else if (gl2 && activeFence !== null) {
        gl2.deleteSync(activeFence);
        activeFence = null;
        activeFenceDefers = 0;
      }

      const rawDtMs = now - lastTimestamp;
      const dt = clampFrameDelta(now, lastTimestamp, 0.05);
      lastTimestamp = now;

      // Smooth hardware adaptive DPR step-down (and masked software-adapter detection)
      if (!effectiveSoftwarePacing && warmedUp && rawDtMs > 24 && rawDtMs < 450) {
        if (rawDtMs > 95) {
          swFallbackStreak += 1;
          if (swFallbackStreak >= 3) {
            effectiveSoftwarePacing = true;
            currentDpr = Math.min(currentDpr, 0.85);
            lastAppliedDpr = currentDpr;
            renderer.setPixelRatio(currentDpr);
            renderer.setSize(lastW, lastH, false);
          }
        } else {
          swFallbackStreak = 0;
        }
        slowHwFrameStreak += 1;
        if (slowHwFrameStreak >= 6) {
          slowHwFrameStreak = 0;
          const nextStep = DPR_STEPS.find((s) => s < currentDpr - 0.02);
          if (nextStep !== undefined && nextStep !== lastAppliedDpr) {
            currentDpr = nextStep;
            lastAppliedDpr = currentDpr;
            renderer.setPixelRatio(currentDpr);
            renderer.setSize(lastW, lastH, false);
          }
        }
      } else {
        slowHwFrameStreak = 0;
        swFallbackStreak = 0;
      }

      const props = livePropsRef.current;
      const pulse = pulseStateRef.current;
      const reducedMotion = reducedMotionRef.current;
      const simDt = props.movementPaused ? 0 : dt;
      oscClockSec += simDt;
      const realOscTime = oscClockSec;

      if (!props.movementPaused) {
        telemetryGuard.beginFrame(performance.now());
      }

      if (props.powerReserveHours > 0.1 && simDt > 0) {
        simTimeSec += simDt * props.timeWarp;
      }

      if (pulse.windVelocity > 0.05) {
        const deltaWind = pulse.windVelocity * dt;
        pulse.windingBoostRad += deltaWind;
        rig.crownGroup.rotation.x += deltaWind * 1.4;
        pulse.windVelocity *= Math.pow(0.08, dt);
      }

      pulse.topPusherDepress =
        pulse.topPusherDepress > 0.005 ? pulse.topPusherDepress * Math.pow(0.015, dt) : 0;
      pulse.bottomPusherDepress =
        pulse.bottomPusherDepress > 0.005 ? pulse.bottomPusherDepress * Math.pow(0.015, dt) : 0;
      rig.topPusherPiston.position.x = -pulse.topPusherDepress * 0.11;
      rig.bottomPusherPiston.position.x = -pulse.bottomPusherDepress * 0.11;

      rig.columnWheelGroup.rotation.z +=
        (pulse.columnWheelStep - rig.columnWheelGroup.rotation.z) * Math.min(1, dt * 12);

      const angles = computeMovementAngles({
        calibreId: props.config.calibreId,
        simTimeSec,
        chronoElapsedMs: props.chronoElapsedMs,
        powerReserveHours: props.powerReserveHours,
        realClockTimeSec: simTimeSec,
        windingBoostRad: pulse.windingBoostRad,
      });
      const oscAngles = computeMovementAngles({
        calibreId: props.config.calibreId,
        simTimeSec: realOscTime,
        chronoElapsedMs: props.chronoElapsedMs,
        powerReserveHours: props.powerReserveHours,
      });

      const isSilicon = props.hairspringMaterial === 'silicon-spiromax';
      const targetHairspringMat = isSilicon
        ? rig.siliconHairspringMat
        : rig.nivaroxHairspringMat;
      if (rig.hairspringMesh.material !== targetHairspringMat) {
        rig.hairspringMesh.material = targetHairspringMat;
      }

      rig.tourbillonCageGroup.rotation.z = angles.tourbillonCageRad;
      const spasm = props.isMagnetized ? props.magneticSpasmIntensity : 0;
      if (spasm > 0.02 && props.powerReserveHours > 0.1) {
        const chaoticBurst =
          Math.sin(realOscTime * 46) * 0.24 +
          Math.sin(realOscTime * 97) * 0.15 +
          Math.cos(realOscTime * 131) * 0.09;
        rig.balanceWheelGroup.rotation.z =
          oscAngles.balanceWheelRad * (1 - spasm * 0.36) + chaoticBurst * spasm;
        const spasmScale =
          oscAngles.hairspringScale + Math.sin(realOscTime * 79) * 0.055 * spasm;
        rig.hairspringMesh.scale.set(spasmScale, spasmScale, 1);
        rig.hairspringMesh.rotation.z = Math.sin(realOscTime * 61) * 0.28 * spasm;
        rig.nivaroxHairspringMat.emissive.setHex(0xe11d48);
        rig.nivaroxHairspringMat.emissiveIntensity =
          0.25 + 0.55 * spasm * (0.5 + 0.5 * Math.sin(realOscTime * 16));
      } else {
        rig.balanceWheelGroup.rotation.z = oscAngles.balanceWheelRad;
        rig.hairspringMesh.scale.set(oscAngles.hairspringScale, oscAngles.hairspringScale, 1);
        rig.hairspringMesh.rotation.z = 0;
        rig.nivaroxHairspringMat.emissiveIntensity = 0;
      }
      rig.escapeWheelMesh.rotation.z = oscAngles.escapeWheelRad;

      if (props.magnetLabActive && props.isMagnetized) {
        rig.tourbMagneticAuraMat.color.setHex(0xf43f5e);
        rig.tourbMagneticAuraMat.opacity = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(realOscTime * 10));
      } else if (props.magnetLabActive && isSilicon && props.magneticFluxGauss >= 800) {
        rig.tourbMagneticAuraMat.color.setHex(0x10b981);
        rig.tourbMagneticAuraMat.opacity = 0.26 + 0.16 * Math.sin(realOscTime * 4);
      } else {
        rig.tourbMagneticAuraMat.opacity = 0;
      }
      rig.tourbMagneticAuraRing.visible = rig.tourbMagneticAuraMat.opacity > 0.01;

      rig.barrelMesh.rotation.z = angles.mainspringBarrelRad;
      smoothCoilTightness +=
        (props.mainspringCoilTightness - smoothCoilTightness) * Math.min(1, dt * 6.5);
      const coilScale = 1.04 - smoothCoilTightness * 0.24;
      rig.mainspringCoilMesh.scale.set(coilScale, coilScale, 1);
      rig.mainspringCoilMesh.rotation.z =
        angles.mainspringBarrelRad * 1.45 + smoothCoilTightness * Math.PI * 1.6;
      rig.mainspringCoilMat.emissiveIntensity =
        0.16 + (pulse.windVelocity > 0.2 ? Math.min(0.65, pulse.windVelocity * 0.06) : 0);

      rig.centerWheelMesh.rotation.z = angles.centerWheelRad;
      rig.thirdWheelMesh.rotation.z = angles.thirdWheelRad;
      rig.fourthWheelMesh.rotation.z = angles.fourthWheelRad;

      rig.hourHandPivot.rotation.z = angles.hourHandRad;
      rig.minuteHandPivot.rotation.z = angles.minuteHandRad;
      rig.chronoSecondsPivot.rotation.z = angles.chronoSecondsRad;
      rig.rattrapanteHandPivot.rotation.z = angles.chronoSecondsRad * 0.94;
      rig.chronoMinutesPivot.rotation.z = angles.chronoMinutesRad;
      rig.powerReserveNeedlePivot.rotation.z = angles.powerReserveNeedleRad;

      rig.lumeShader.update({
        lumeHex: cachedDial.lumeHex,
        lumeNight: props.lumeNight,
        timeSec: realOscTime,
      });

      const haloPulse = 0.24 + 0.16 * (0.5 + 0.5 * Math.sin(realOscTime * 2.8));
      rig.crownHaloMat.opacity =
        hoveredTarget === 'crown' || dragMode === 'crown' ? 0.9 : haloPulse + 0.06;
      rig.pusherHaloMats['pusher-top'].opacity =
        hoveredTarget === 'pusher-top' || pulse.topPusherDepress > 0.05 ? 0.9 : haloPulse;
      rig.pusherHaloMats['pusher-bottom'].opacity =
        hoveredTarget === 'pusher-bottom' || pulse.bottomPusherDepress > 0.05 ? 0.9 : haloPulse;

      if (magnetAssembly !== null) {
        magnetAssembly.updateVisuals({
          active: props.magnetLabActive,
          distanceCm: props.magnetDistanceCm,
          fluxGauss: props.magneticFluxGauss,
          isMagnetized: props.isMagnetized,
          timeSec: realOscTime,
          dt,
          hovered: hoveredTarget === 'magnet' || dragMode === 'magnet',
        });
      }

      let tourShowRearCaseback = false;
      let tourHideActor = false;
      if (tourSimState.active) {
        const prevStopIdx = tourSimState.stopIndex;
        if (!props.movementPaused) {
          tourSimState = advanceHorologyTour(tourSimState, simDt);
        }
        if (tourSimState.stopIndex !== prevStopIdx) {
          props.onTourStopChange?.(tourSimState.stopIndex);
        }
        const tourMeta = sampleHorologyTourCameraInto(
          tourSimState,
          tourSamplePos,
          tourSampleLook,
          reducedMotion,
        );
        camGoal.pos.set(tourSamplePos.x, tourSamplePos.y, tourSamplePos.z);
        camGoal.look.set(tourSampleLook.x, tourSampleLook.y, tourSampleLook.z);
        tourShowRearCaseback = tourMeta.showRearCaseback;
        tourHideActor = tourMeta.hideActor;
      }

      const isCasebackView = props.cameraPreset === 'caseback' || tourShowRearCaseback;

      smoothExplode += (props.explodeProgress - smoothExplode) * frameDamping(18.0, dt);
      rig.layer6Sapphire.position.z = 2.85 * smoothExplode;
      rig.layer5Bezel.position.z = 1.98 * smoothExplode;
      rig.layer4Hands.position.z = 1.18 * smoothExplode;
      rig.layer3SkeletonDial.position.z = 0.50 * smoothExplode;
      rig.layer2Tourbillon.position.z = -0.10 * smoothExplode;
      rig.layer1GearTrain.position.z = -0.95 * smoothExplode;
      rig.layer0Case.position.z = -1.82 * smoothExplode;

      rig.guideRingMat.opacity =
        smoothExplode > 0.05 ? Math.min(0.32, smoothExplode * 0.36) : 0;
      rig.guideRingsInstanced.visible = rig.guideRingMat.opacity > 0.01;
      const showRearBack = isCasebackView || smoothExplode > 0.08;
      rig.casebackRingMesh.visible = showRearBack;
      rig.rearCrystal.visible = showRearBack;

      if (rig.guideRingsInstanced.visible) {
        layerZPositions[0] = rig.layer0Case.position.z - 0.08;
        layerZPositions[1] = rig.layer1GearTrain.position.z;
        layerZPositions[2] = rig.layer2Tourbillon.position.z;
        layerZPositions[3] = rig.layer3SkeletonDial.position.z;
        layerZPositions[4] = rig.layer4Hands.position.z + 0.08;
        layerZPositions[5] = rig.layer5Bezel.position.z + 0.06;
        layerZPositions[6] = rig.layer6Sapphire.position.z + 0.24;
        const gz0 =
          props.focusedLayer && props.focusedLayer >= 1 && props.focusedLayer <= 7
            ? layerZPositions[props.focusedLayer - 1]
            : rig.layer6Sapphire.position.z + 0.32;
        guideRingZs[0] = gz0;
        guideRingZs[1] = rig.layer4Hands.position.z + 0.16;
        guideRingZs[2] = rig.layer1GearTrain.position.z - 0.04;
        guideRingZs[3] = rig.layer0Case.position.z - 0.12;
        for (let g = 0; g < 4; g += 1) {
          rig.dummy.position.set(0, 0, guideRingZs[g]);
          rig.dummy.rotation.set(0, 0, 0);
          rig.dummy.scale.setScalar(1);
          rig.dummy.updateMatrix();
          rig.guideRingsInstanced.setMatrixAt(g, rig.dummy.matrix);
        }
        rig.guideRingsInstanced.instanceMatrix.needsUpdate = true;
      }

      const orbitAlpha = frameDamping(8.0, dt);
      orbitYaw += (orbitTargetYaw - orbitYaw) * orbitAlpha;
      orbitPitch += (orbitTargetPitch - orbitPitch) * orbitAlpha;
      const subtleTurn =
        dragMode !== 'none' || reducedMotion || props.movementPaused
          ? 0
          : Math.sin(realOscTime * 0.42) * 0.024;
      rig.watchRoot.rotation.y = orbitYaw + subtleTurn;
      rig.watchRoot.rotation.x = orbitPitch;
      rig.watchRoot.position.y = 0.48 * smoothExplode;

      const targetRetract = isCasebackView
        ? 1.0
        : Math.min(0.32, Math.max(0, (smoothExplode - 0.15) * 0.45));
      smoothRetractCradle += (targetRetract - smoothRetractCradle) * frameDamping(7.0, dt);
      rig.strapPadsInstanced.visible = !isCasebackView && smoothExplode < 0.35;
      rig.claspMesh.visible = rig.strapPadsInstanced.visible;
      if (!rig.strapPadsInstanced.visible) {
        rig.strapStitchesInstanced.visible = false;
        rig.braceletMidLinksInstanced.visible = false;
      } else {
        rig.strapStitchesInstanced.visible = !cachedIsBracelet;
        rig.braceletMidLinksInstanced.visible = cachedIsBracelet;
      }

      benchAssembly.update({
        retractCradle: smoothRetractCradle,
        orbitYaw: rig.watchRoot.rotation.y,
        orbitPitch: rig.watchRoot.rotation.x,
        timeSec: realOscTime,
        fluxGauss:
          props.atelierPhase === 'gauss-shield'
            ? Math.max(props.magneticFluxGauss, 4800)
            : props.magneticFluxGauss,
        isMagnetized: props.isMagnetized,
        lumeNight: props.lumeNight,
        daylightSalon: props.daylightSalon,
      });

      livingWatchmaker.update({
        phaseId: props.atelierPhase,
        timeSec: realOscTime,
        dt,
        lumeNight: props.lumeNight,
        daylightSalon: props.daylightSalon,
        explodeProgress: smoothExplode,
        hideForCaseback: props.cameraPreset === 'caseback' || tourHideActor,
        reducedMotion,
        movementPaused: props.movementPaused,
        frequencyHz: cachedCalibre.frequencyHz,
      });

      const tiltDeg = Math.round(Math.min(90, (Math.hypot(orbitYaw, orbitPitch) / 1.1) * 90));
      if (Math.abs(tiltDeg - lastReportedTilt) >= 3) {
        lastReportedTilt = tiltDeg;
        props.onGravityTiltChange?.(tiltDeg);
      }

      const camAlpha = frameDamping(tourSimState.active ? 14.0 : 16.0, dt);
      const zScale = Math.max(0.68, Math.min(1.42, props.zoomScale ?? 1.0));
      camDesiredPos.copy(camGoal.pos).sub(camGoal.look).multiplyScalar(zScale).add(camGoal.look);
      camera.position.lerp(camDesiredPos, camAlpha);
      camCurrentLook.lerp(camGoal.look, camAlpha);
      camera.lookAt(camCurrentLook);

      renderer.render(scene, camera);
      props.postRenderHookRef?.current?.();

      if (gl2) {
        activeFence = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        activeFenceCreatedAt = performance.now();
        activeFenceDefers = 0;
        gl2.flush();
      }

      if (!props.movementPaused) {
        const recorded = telemetryGuard.endFrame(performance.now());
        if (recorded) {
          renderedFramesCount += 1;
          const snap = telemetryGuard.getSnapshot();
          if (snap.totalFramesRecorded <= 4 || snap.totalFramesRecorded % 8 === 0) {
            publishRuntimeTelemetry(false);
          }
        }
      }

      if (props.onTourbillonAnchorUpdate && now - lastAnchorReportMs > 320) {
        lastAnchorReportMs = now;
        rig.tourbillonAnchor.getWorldPosition(tourbWorldPos);
        tourbWorldPos.project(camera);
        props.onTourbillonAnchorUpdate({
          x: (tourbWorldPos.x * 0.5 + 0.5) * cachedRect.width,
          y: (-tourbWorldPos.y * 0.5 + 0.5) * cachedRect.height,
        });
      }

      scheduleNextFrame();
    };

    const syncSchedule = () => {
      if (isDisposed) return;
      const running = shouldRunStage();
      telemetryGuard.setPaused(!running || Boolean(livePropsRef.current.movementPaused));
      if (running) {
        lastTimestamp = performance.now();
        scheduleNextFrame();
      } else {
        clearScheduledTick();
      }
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
              syncSchedule();
            },
            { threshold: 0.05 },
          )
        : null;
    io?.observe(container);

    const onVisibilityChange = () => {
      syncSchedule();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onExternalPause = (evt: Event) => {
      const detail = (evt as CustomEvent<{ paused?: boolean }>).detail;
      externalPaused = Boolean(detail?.paused);
      syncSchedule();
    };
    window.addEventListener('tvt:pause-bg-webgl', onExternalPause);

    livingWatchmaker.update({
      phaseId: livePropsRef.current.atelierPhase,
      timeSec: 0,
      dt: 0.05,
      lumeNight: livePropsRef.current.lumeNight,
      daylightSalon: livePropsRef.current.daylightSalon,
      explodeProgress: livePropsRef.current.explodeProgress,
      hideForCaseback: livePropsRef.current.cameraPreset === 'caseback',
      reducedMotion: true,
      movementPaused: livePropsRef.current.movementPaused,
      frequencyHz: getCalibreById(livePropsRef.current.config.calibreId).frequencyHz,
    });

    if (!isSoftware) {
      try {
        renderer.compile(scene, camera);
      } catch {
        // Safe shader prewarm fallback
      }
    }

    renderer.render(scene, camera);
    isMountedReady = true;
    syncSchedule();

    return () => {
      isDisposed = true;
      clearScheduledTick();
      if (shadowDebounceTimer !== 0) window.clearTimeout(shadowDebounceTimer);
      if (casebackDebounceTimer !== 0) window.clearTimeout(casebackDebounceTimer);
      if (gl2 && activeFence !== null) {
        gl2.deleteSync(activeFence);
        activeFence = null;
      }

      window.removeEventListener('wheel', onScrollActivity);
      window.removeEventListener('scroll', onScrollActivity);
      window.removeEventListener('tvt:pause-bg-webgl', onExternalPause);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      io?.disconnect();
      ro?.disconnect();
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('wheel', onCanvasWheel);

      livePropsRef.current.onCanvasReady?.(null);
      sceneUpdaterRef.current = null;
      livingWatchmaker.dispose();
      magnetAssembly?.dispose();
      benchAssembly.dispose();
      coveDome.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      rig.nivaroxHairspringMat.dispose();
      rig.siliconHairspringMat.dispose();
      rig.cotesShader.material.dispose();
      rig.sapphireShader.material.dispose();
      rig.lumeShader.material.dispose();
      casebackTexture?.dispose();
      neutralWhiteTex.dispose();
      rig.genevaTex.dispose();
      rig.forgedCarbonTex.dispose();
      rig.leatherBumpTex.dispose();
      envMap.dispose();
      telemetryGuard.dispose();
      publishRuntimeTelemetry(true);
      renderer.dispose();
    };
  }, [fpsTextRef]);

  if (webglError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center">
        <svg viewBox="0 0 200 200" className="h-44 w-44 text-[var(--gold)]" fill="none">
          <circle cx="100" cy="100" r="82" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="100" cy="100" r="64" stroke="currentColor" strokeWidth="1" strokeDasharray="4 4" />
          <circle cx="100" cy="134" r="24" stroke="#e11d48" strokeWidth="2" />
          <circle cx="100" cy="134" r="5" fill="#e11d48" />
          <path d="M100 100L72 72M100 100L138 68" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <p className="mt-4 font-mono-tech text-xs tracking-widest uppercase text-[var(--muted)]">
          CHRONOS TOURBILLON BLUEPRINT FALLBACK
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-full w-full cursor-grab select-none active:cursor-grabbing"
      aria-label="Interactive 3D Swiss Mechanical Tourbillon Watch on Geneva Master-Watchmaker Walnut Bench"
    />
  );
});

export default TourbillonStage3D;
