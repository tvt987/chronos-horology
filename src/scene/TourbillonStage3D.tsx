import { useEffect, useRef, useState, type RefObject } from 'react';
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
import type { BenchHairspringMaterial } from '../engines/watchmakerBenchEngine';
import type {
  CameraPresetId,
  ThemeMode,
  TimeWarpSpeed,
  WatchConfiguration,
} from '../types/horology';
import { createCasebackTexture } from './casebackTexture';
import { createGenevaWatchmakerBenchAssembly } from './genevaSalonBench3D';
import {
  createCotesDeGeneveGuillocheMaterial,
  createGenevaSalonCoveDome,
  createSapphireCrystalARMaterial,
  createSuperLumiNovaNightMaterial,
  mergeCompatibleGeometries,
  normalizePlanarBoxUVs,
} from './horologyShaders';
import { createHorseshoeMagnetAssembly } from './magnetLab3D';
import {
  buildWatchAtelierEnvironment,
  createCotesDeGeneveTexture,
  createForgedCarbonTexture,
  createLeatherGrainTexture,
} from './watchEnvironment';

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
  movementPaused?: boolean;
  resetSignal?: number;
  zoomScale?: number;
  onZoomScaleChange?: (nextZoom: number) => void;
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

function detectIsSoftwareGpu(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(gl.getParameter(gl.RENDERER) ?? '');
    const vendorStr = ext
      ? String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) ?? '')
      : String(gl.getParameter(gl.VENDOR) ?? '');
    return SOFTWARE_GPU_RE.test(rendererStr) || SOFTWARE_GPU_RE.test(vendorStr);
  } catch {
    return false;
  }
}

function createGearGeometry(
  teeth: number,
  outerR: number,
  rootR: number,
  hubR: number,
  thickness: number,
  spokes = 5,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i += 1) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.66;
    const a4 = a0 + step * 0.78;

    const p0x = Math.cos(a0) * rootR;
    const p0y = Math.sin(a0) * rootR;
    if (i === 0) shape.moveTo(p0x, p0y);
    else shape.lineTo(p0x, p0y);

    shape.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    shape.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
  }
  shape.closePath();

  const innerRimR = rootR * 0.8;
  if (spokes > 0 && innerRimR - hubR > 0.08) {
    const sector = (Math.PI * 2) / spokes;
    const margin = 0.14;
    for (let s = 0; s < spokes; s += 1) {
      const startA = s * sector + margin;
      const endA = (s + 1) * sector - margin;
      if (endA > startA + 0.1) {
        const hole = new THREE.Path();
        hole.moveTo(Math.cos(startA) * hubR, Math.sin(startA) * hubR);
        hole.absarc(0, 0, hubR, startA, endA, false);
        hole.lineTo(Math.cos(endA) * innerRimR, Math.sin(endA) * innerRimR);
        hole.absarc(0, 0, innerRimR, endA, startA, true);
        hole.closePath();
        shape.holes.push(hole);
      }
    }
  }

  const centerHole = new THREE.Path();
  centerHole.absarc(0, 0, Math.min(hubR * 0.45, 0.06), 0, Math.PI * 2, true);
  shape.holes.push(centerHole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 4,
  });
  geo.translate(0, 0, -thickness / 2);
  return normalizePlanarBoxUVs(geo, 0.65);
}

function createOctagonalRingGeometry(
  outerR: number,
  innerR: number,
  depth: number,
  bevelSize = 0.045,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const sides = 8;
  for (let i = 0; i < sides; i += 1) {
    const a = (i * Math.PI * 2) / sides + Math.PI / 8;
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR * 1.035;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 28,
  });
  geo.translate(0, 0, -depth / 2);
  return normalizePlanarBoxUVs(geo, 0.5);
}

function createWatchHandGeometry(
  length: number,
  tail: number,
  width: number,
  thickness: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, length);
  shape.lineTo(width, length * 0.18);
  shape.lineTo(width * 0.65, -tail);
  shape.lineTo(-width * 0.65, -tail);
  shape.lineTo(-width, length * 0.18);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.3,
    bevelSize: 0.005,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -thickness / 2);
  return normalizePlanarBoxUVs(geo, 0.7);
}

function createBreguetHairspringGeometry(
  turns = 4.5,
  minR = 0.06,
  maxR = 0.27,
  tubeR = 0.0075,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = 64;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = minR + (maxR - minR) * t;
    const z = t > 0.88 ? (t - 0.88) * 0.14 : 0;
    pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 64, tubeR, 5, false);
}

function createMainspringSpiralGeometry(
  turns = 6.2,
  minR = 0.1,
  maxR = 0.42,
  tubeR = 0.013,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = 72;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = minR + (maxR - minR) * t;
    pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 72, tubeR, 5, false);
}

function createSapphireDomeGeometry(radius: number, domeHeight: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const segs = 14;
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const r = t * radius;
    const y = Math.cos(t * Math.PI * 0.5) * domeHeight;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 36);
  geo.rotateX(Math.PI / 2);
  return normalizePlanarBoxUVs(geo, 0.5);
}

function countGeometryTris(geo: THREE.BufferGeometry): number {
  const idx = geo.getIndex();
  if (idx) return Math.floor(idx.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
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

export function TourbillonStage3D({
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
  movementPaused = false,
  resetSignal = 0,
  zoomScale = 1.0,
  onZoomScaleChange,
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
    movementPaused,
    zoomScale,
    onZoomScaleChange,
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
    movementPaused,
    zoomScale,
    onZoomScaleChange,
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
    setPausedState: (paused: boolean) => void;
    invalidateShadows: () => void;
  } | null>(null);

  useEffect(() => {
    sceneUpdaterRef.current?.applyAppearance(config, lumeNight, daylightSalon, theme);
  }, [config, lumeNight, daylightSalon, theme]);

  useEffect(() => {
    sceneUpdaterRef.current?.setCameraGoal(cameraPreset, magnetLabActive);
  }, [cameraPreset, magnetLabActive, resetSignal]);

  useEffect(() => {
    sceneUpdaterRef.current?.setPausedState(movementPaused);
  }, [movementPaused]);

  useEffect(() => {
    sceneUpdaterRef.current?.invalidateShadows();
  }, [explodeProgress]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Rule 10: preserveDrawingBuffer MUST be false to avoid SwiftShader compositor stalls!
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglError(true);
      return;
    }

    const gl = renderer.getContext();
    const isSoftware = detectIsSoftwareGpu(gl);
    const renderTier: RenderTier = isSoftware ? 'balanced-swiftshader' : 'high-gpu';
    const gl2 =
      typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext
        ? gl
        : null;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = isSoftware ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = !isSoftware;
    renderer.shadowMap.needsUpdate = true;

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.replaceChildren(renderer.domElement);
    livePropsRef.current.onCanvasReady?.(renderer.domElement);

    // Wave 14 ClientPerfTelemetryGuard (skipFirstN: 5, direct DOM textContent mutation, 0 rAF setState)
    const telemetryGuard = new ClientPerfTelemetryGuard({
      skipFirstN: 3,
      windowSize: 16,
      domUpdateStride: 1,
      tierLabel: isSoftware ? 'SW' : 'GPU',
    });
    if (fpsTextRef?.current) {
      telemetryGuard.bindElement(fpsTextRef.current);
    }

    const scene = new THREE.Scene();
    const envMap = buildWatchAtelierEnvironment(renderer);
    scene.environment = envMap;

    // 1. Custom GLSL #1: Radial Geneva Salon Cove Dome Backdrop (0 flat void!)
    const coveDome = createGenevaSalonCoveDome();
    scene.add(coveDome.mesh);

    // 2. Sculpted Geneva Master-Watchmaker Walnut & Racing-Emerald Calfskin Cushion Bench
    //    (also mounts Custom GLSL #4 MagneticFieldFluxGLSL on left Gauss reference dock!)
    const benchAssembly = createGenevaWatchmakerBenchAssembly();
    scene.add(benchAssembly.group);

    // 3. Sculpted 3D Neodymium Horseshoe Magnet Assembly (visible in Magnet Lab mode)
    const magnetAssembly = createHorseshoeMagnetAssembly();
    scene.add(magnetAssembly.group);

    const camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || 960) / (container.clientHeight || 600),
      0.1,
      100,
    );
    const initialCam = CAMERA_PRESETS[livePropsRef.current.cameraPreset];
    camera.position.set(...initialCam.pos);
    camera.lookAt(...initialCam.look);

    // Studio Atelier Lighting Rig — ZERO PointLights (Rule 10), Real PCFShadowMap DirectionalLight
    const hemiLight = new THREE.HemisphereLight(0xfff6e5, 0x1e2f26, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff3de, 2.35);
    keyLight.position.set(4.2, 6.4, 5.8);
    keyLight.castShadow = true;
    const shadowSize = isSoftware ? 512 : 2048;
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

    let isMountedReady = false;
    const invalidateShadows = () => {
      renderer.shadowMap.needsUpdate = true;
      if (isMountedReady) {
        telemetryGuard.skipNextFrames(1);
      }
    };

    // Procedural PBR Textures
    const genevaTex = createCotesDeGeneveTexture();
    const forgedCarbonTex = createForgedCarbonTexture();
    const leatherBumpTex = createLeatherGrainTexture();

    // Custom GLSL #2, #3, #5
    const cotesShader = createCotesDeGeneveGuillocheMaterial();
    const sapphireShader = createSapphireCrystalARMaterial();
    const lumeShader = createSuperLumiNovaNightMaterial();

    // Fast PBR Standard Materials (avoiding SwiftShader clearcoat stalls)
    const caseMetalMat = new THREE.MeshStandardMaterial({
      color: 0xd9a17a,
      metalness: 0.85,
      roughness: 0.21,
      envMapIntensity: 2.05,
    });

    const bezelMetalMat = new THREE.MeshStandardMaterial({
      color: 0xe2ae88,
      metalness: 0.87,
      roughness: 0.16,
      envMapIntensity: 2.25,
    });

    const titaniumScrewMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.92,
      roughness: 0.22,
    });

    const bluedScrewMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      metalness: 0.88,
      roughness: 0.16,
      envMapIntensity: 1.4,
    });

    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x161922,
      map: genevaTex,
      metalness: 0.72,
      roughness: 0.38,
    });

    const brassGearMat = new THREE.MeshStandardMaterial({
      color: 0xdcb46a,
      metalness: 0.94,
      roughness: 0.22,
    });

    const rhodiumGearMat = new THREE.MeshStandardMaterial({
      color: 0xdbe3ee,
      metalness: 0.95,
      roughness: 0.18,
    });

    const rubyJewelMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0xbe123c,
      emissiveIntensity: 0.45,
      metalness: 0.18,
      roughness: 0.1,
    });

    const dialAccentMat = new THREE.MeshStandardMaterial({
      color: 0xd4a373,
      metalness: 0.92,
      roughness: 0.18,
    });

    const chronoHandMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x9f1239,
      emissiveIntensity: 0.25,
      metalness: 0.55,
      roughness: 0.22,
    });

    const strapMainMat = new THREE.MeshStandardMaterial({
      color: 0x1c1816,
      bumpMap: leatherBumpTex,
      bumpScale: 0.03,
      roughness: 0.7,
      metalness: 0.08,
    });

    const strapStitchMat = new THREE.MeshStandardMaterial({
      color: 0xb88b5a,
      roughness: 0.55,
      metalness: 0.25,
    });

    const guideRingMat = new THREE.MeshBasicMaterial({
      color: 0xd8b263,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });

    const watchRoot = new THREE.Group();
    scene.add(watchRoot);

    const layer0Case = new THREE.Group();
    const layer1GearTrain = new THREE.Group();
    const layer2Tourbillon = new THREE.Group();
    const layer3SkeletonDial = new THREE.Group();
    const layer4Hands = new THREE.Group();
    const layer5Bezel = new THREE.Group();
    const layer6Sapphire = new THREE.Group();

    watchRoot.add(
      layer0Case,
      layer1GearTrain,
      layer2Tourbillon,
      layer3SkeletonDial,
      layer4Hands,
      layer5Bezel,
      layer6Sapphire,
    );

    const dummy = new THREE.Object3D();

    // 4 Exploded Alignment Guide Rings batched into 1 InstancedMesh (1 draw call!)
    const guideRingGeo = new THREE.RingGeometry(1.76, 1.785, 48);
    const guideRingsInstanced = new THREE.InstancedMesh(guideRingGeo, guideRingMat, 4);
    guideRingsInstanced.userData.isTransparentOverlay = true;
    watchRoot.add(guideRingsInstanced);

    // ========================================================================
    // LAYER 0: CASE MID-BODY, LUGS, FLUTED CROWN, PUSHERS, CASEBACK & STRAPS
    // ========================================================================
    const caseBodyGeo = createOctagonalRingGeometry(2.04, 1.56, 0.44, 0.06);
    caseBodyGeo.translate(0, 0, -0.05);

    const caseLiner = new THREE.Mesh(
      new THREE.CylinderGeometry(1.57, 1.57, 0.48, 40, 1, true),
      plateMat,
    );
    caseLiner.rotation.x = Math.PI / 2;
    caseLiner.position.z = -0.04;
    caseLiner.userData.isHero = true;
    layer0Case.add(caseLiner);

    // 4 Sculpted Integrated Lugs merged into 1 BufferGeometry (1 draw call!)
    const lugShape = new THREE.Shape();
    lugShape.moveTo(-0.24, 0);
    lugShape.lineTo(0.24, 0);
    lugShape.lineTo(0.17, 0.68);
    lugShape.lineTo(-0.17, 0.68);
    lugShape.closePath();
    const baseLugGeo = new THREE.ExtrudeGeometry(lugShape, {
      depth: 0.32,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    baseLugGeo.translate(0, 0, -0.16);
    const lugPositions: Array<[number, number, number]> = [
      [-1.12, 1.72, 0.08],
      [1.12, 1.72, -0.08],
      [-1.12, -1.72, Math.PI - 0.08],
      [1.12, -1.72, Math.PI + 0.08],
    ];
    const lugGeos = lugPositions.map(([lx, ly, rotZ]) => {
      const g = baseLugGeo.clone();
      const m4 = new THREE.Matrix4();
      const euler = new THREE.Euler(ly > 0 ? 0.18 : -0.18, 0, rotZ, 'XYZ');
      m4.compose(new THREE.Vector3(lx, ly, -0.12), new THREE.Quaternion().setFromEuler(euler), new THREE.Vector3(1, 1, 1));
      g.applyMatrix4(m4);
      return g;
    });
    baseLugGeo.dispose();
    const mergedLugsGeo = mergeCompatibleGeometries(lugGeos);

    // Fluted Winding Crown at 3H (+X) with 18 radial flutes batched into 1 InstancedMesh!
    const crownGroup = new THREE.Group();
    crownGroup.position.set(2.12, 0, -0.02);
    layer0Case.add(crownGroup);

    const crownTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.24, 20),
      titaniumScrewMat,
    );
    crownTube.rotation.z = Math.PI / 2;
    crownGroup.add(crownTube);

    const crownBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.29, 0.27, 0.24, 20),
      caseMetalMat,
    );
    crownBody.rotation.z = Math.PI / 2;
    crownBody.position.x = 0.14;
    crownBody.castShadow = true;
    crownGroup.add(crownBody);

    const fluteGeo = new THREE.BoxGeometry(0.22, 0.035, 0.045);
    const flutesInstanced = new THREE.InstancedMesh(fluteGeo, bezelMetalMat, 18);
    for (let i = 0; i < 18; i += 1) {
      const a = (i * Math.PI * 2) / 18;
      dummy.position.set(0.14, Math.cos(a) * 0.285, Math.sin(a) * 0.285);
      dummy.rotation.set(a, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      flutesInstanced.setMatrixAt(i, dummy.matrix);
    }
    flutesInstanced.instanceMatrix.needsUpdate = true;
    crownGroup.add(flutesInstanced);

    const crownRubyCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.04, 18),
      rubyJewelMat,
    );
    crownRubyCap.rotation.z = Math.PI / 2;
    crownRubyCap.position.x = 0.27;
    crownGroup.add(crownRubyCap);

    const crownHaloMat = new THREE.MeshBasicMaterial({
      color: 0xe8c97e,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const crownHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.016, 8, 28),
      crownHaloMat,
    );
    crownHalo.rotation.y = Math.PI / 2;
    crownHalo.position.x = 0.16;
    crownHalo.userData.isTransparentOverlay = true;
    crownGroup.add(crownHalo);

    const crownHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    crownHitMesh.position.x = 0.16;
    crownHitMesh.userData.interactiveId = 'crown';
    crownGroup.add(crownHitMesh);

    const gTop = new THREE.BoxGeometry(0.28, 0.18, 0.26);
    gTop.rotateZ(-0.22);
    gTop.translate(1.98, 0.34, -0.02);
    const gBot = new THREE.BoxGeometry(0.28, 0.18, 0.26);
    gBot.rotateZ(0.22);
    gBot.translate(1.98, -0.34, -0.02);
    const caseChassisGeo = mergeCompatibleGeometries([caseBodyGeo, mergedLugsGeo, gTop, gBot], 0.5);
    const caseBodyMesh = new THREE.Mesh(caseChassisGeo, caseMetalMat);
    caseBodyMesh.castShadow = true;
    caseBodyMesh.receiveShadow = true;
    caseBodyMesh.userData.isHero = true;
    layer0Case.add(caseBodyMesh);

    // Twin Chronograph Pushers (2H & 4H)
    const pusherHitMeshes: THREE.Mesh[] = [];
    const pusherHaloMats: Record<'pusher-top' | 'pusher-bottom', THREE.MeshBasicMaterial> = {
      'pusher-top': new THREE.MeshBasicMaterial({
        color: 0xe8c97e,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      'pusher-bottom': new THREE.MeshBasicMaterial({
        color: 0xe8c97e,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    };

    const createPusher = (
      angleRad: number,
      interactiveId: 'pusher-top' | 'pusher-bottom',
    ) => {
      const holder = new THREE.Group();
      holder.rotation.z = angleRad;
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.125, 0.18, 16),
        titaniumScrewMat,
      );
      collar.rotation.z = Math.PI / 2;
      collar.position.set(1.96, 0, -0.02);
      holder.add(collar);

      const piston = new THREE.Group();
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.145, 0.13, 0.16, 16),
        caseMetalMat,
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.set(2.14, 0, -0.02);
      piston.add(cap);

      const accentBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.149, 0.149, 0.032, 16),
        angleRad > 0 ? rubyJewelMat : bluedScrewMat,
      );
      accentBand.rotation.z = Math.PI / 2;
      accentBand.position.set(2.12, 0, -0.02);
      piston.add(accentBand);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.215, 0.014, 8, 24),
        pusherHaloMats[interactiveId],
      );
      halo.rotation.y = Math.PI / 2;
      halo.position.set(2.17, 0, -0.02);
      halo.userData.isTransparentOverlay = true;
      piston.add(halo);

      const hitSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 10, 10),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitSphere.position.set(2.14, 0, -0.02);
      hitSphere.userData.interactiveId = interactiveId;
      piston.add(hitSphere);
      pusherHitMeshes.push(hitSphere);

      holder.add(piston);
      layer0Case.add(holder);
      return piston;
    };
    const topPusherPiston = createPusher(0.5, 'pusher-top');
    const bottomPusherPiston = createPusher(-0.5, 'pusher-bottom');

    // Exhibition Caseback + Rear Sapphire Crystal
    let casebackTexture: THREE.CanvasTexture | null = null;
    const casebackMat = new THREE.MeshStandardMaterial({
      transparent: true,
      alphaTest: 0.08,
      metalness: 0.78,
      roughness: 0.28,
      side: THREE.DoubleSide,
    });
    const casebackRingMesh = new THREE.Mesh(new THREE.CircleGeometry(1.94, 48), casebackMat);
    casebackRingMesh.position.z = -0.31;
    casebackRingMesh.rotation.y = Math.PI;
    layer0Case.add(casebackRingMesh);

    const rearCrystal = new THREE.Mesh(
      new THREE.CircleGeometry(1.26, 40),
      sapphireShader.material,
    );
    rearCrystal.position.z = -0.3;
    rearCrystal.rotation.y = Math.PI;
    rearCrystal.userData.isTransparentOverlay = true;
    layer0Case.add(rearCrystal);

    // Articulated Strap Wrapping Snugly Around the Racing-Emerald Calfskin Cushion!
    // Batched into 3 InstancedMeshes (`16` pads, `32` stitches, `16` bracelet mid-links = 3 draw calls total!)
    const padBaseGeo = normalizePlanarBoxUVs(new THREE.BoxGeometry(1, 0.34, 0.13), 0.6);
    const stitchBaseGeo = new THREE.BoxGeometry(0.055, 0.24, 0.148);
    const midLinkBaseGeo = normalizePlanarBoxUVs(new THREE.BoxGeometry(1, 0.29, 0.152), 0.6);

    const strapPadsInstanced = new THREE.InstancedMesh(padBaseGeo, strapMainMat, 16);
    strapPadsInstanced.receiveShadow = true;
    const strapStitchesInstanced = new THREE.InstancedMesh(stitchBaseGeo, strapStitchMat, 32);
    const braceletMidLinksInstanced = new THREE.InstancedMesh(midLinkBaseGeo, bezelMetalMat, 16);

    let padIdx = 0;
    let stitchIdx = 0;
    ([-1, 1] as const).forEach((dirY) => {
      const links = 8;
      for (let i = 0; i < links; i += 1) {
        const t = i / (links - 1);
        const segW = 1.86 - t * 0.36;
        const psi = 0.94 + t * 1.88; // wraps from lug (psi=0.94) over top/bottom (1.57) around pillow back (2.82)
        const yPos = dirY * 2.08 * Math.sin(psi);
        const zPos = -1.16 + 0.96 * Math.cos(psi);
        const rotX = -dirY * psi;

        dummy.position.set(0, yPos, zPos);
        dummy.rotation.set(rotX, 0, 0);
        dummy.scale.set(segW, 1, 1 - t * 0.15);
        dummy.updateMatrix();
        strapPadsInstanced.setMatrixAt(padIdx, dummy.matrix);

        dummy.scale.set(segW * 0.42, 1, 1 - t * 0.15);
        dummy.updateMatrix();
        braceletMidLinksInstanced.setMatrixAt(padIdx, dummy.matrix);
        padIdx += 1;

        [-segW * 0.42, segW * 0.42].forEach((sx) => {
          dummy.position.set(sx, yPos, zPos);
          dummy.rotation.set(rotX, 0, 0);
          dummy.scale.set(1, 1, 1 - t * 0.15);
          dummy.updateMatrix();
          strapStitchesInstanced.setMatrixAt(stitchIdx++, dummy.matrix);
        });
      }
    });
    strapPadsInstanced.instanceMatrix.needsUpdate = true;
    strapStitchesInstanced.instanceMatrix.needsUpdate = true;
    braceletMidLinksInstanced.instanceMatrix.needsUpdate = true;
    layer0Case.add(strapPadsInstanced, strapStitchesInstanced, braceletMidLinksInstanced);

    // Rear Deployant Clasp uniting both strap ends behind the cushion
    const claspMesh = new THREE.Mesh(
      normalizePlanarBoxUVs(new THREE.BoxGeometry(1.52, 0.56, 0.15), 0.6),
      caseMetalMat,
    );
    claspMesh.position.set(0, 0, -2.14);
    layer0Case.add(claspMesh);

    // ========================================================================
    // LAYER 1: MAINPLATE, CÔTES DE GENÈVE GLSL BRIDGES & MESHED GEAR TRAIN
    // ========================================================================
    const mainplateShape = new THREE.Shape();
    mainplateShape.absarc(0, 0, 1.54, 0, Math.PI * 2, false);
    const tourbHole = new THREE.Path();
    tourbHole.absarc(0, -0.78, 0.56, 0, Math.PI * 2, true);
    mainplateShape.holes.push(tourbHole);
    const leftWindow = new THREE.Path();
    leftWindow.absarc(-0.76, 0.22, 0.36, 0, Math.PI * 2, true);
    mainplateShape.holes.push(leftWindow);
    const rightWindow = new THREE.Path();
    rightWindow.absarc(0.76, 0.22, 0.36, 0, Math.PI * 2, true);
    mainplateShape.holes.push(rightWindow);

    const mainplateGeo = new THREE.ExtrudeGeometry(mainplateShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 1,
      curveSegments: 32,
    });
    mainplateGeo.translate(0, 0, -0.15);
    const barrelDrumGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.032, 28);
    barrelDrumGeo.rotateX(Math.PI / 2);
    barrelDrumGeo.translate(0, 0.72, -0.105);
    const mainplateMesh = new THREE.Mesh(mergeCompatibleGeometries([mainplateGeo, barrelDrumGeo], 0.6), plateMat);
    mainplateMesh.userData.isHero = true;
    layer1GearTrain.add(mainplateMesh);

    // Sculpted Côtes de Genève Bridges merged & shaded by CotesDeGeneveGuillocheGLSL!
    const upperBridgeShape = new THREE.Shape();
    upperBridgeShape.moveTo(-1.32, 0.32);
    upperBridgeShape.quadraticCurveTo(0, 1.48, 1.32, 0.32);
    upperBridgeShape.lineTo(1.06, 0.05);
    upperBridgeShape.quadraticCurveTo(0, 0.85, -1.06, 0.05);
    upperBridgeShape.closePath();
    const upperBridgeGeo = new THREE.ExtrudeGeometry(upperBridgeShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    upperBridgeGeo.translate(0, 0, -0.02);

    const leftFlankGeo = new THREE.BoxGeometry(0.28, 0.86, 0.055);
    leftFlankGeo.rotateZ(0.42);
    leftFlankGeo.translate(-0.98, -0.45, -0.01);
    const rightFlankGeo = new THREE.BoxGeometry(0.28, 0.86, 0.055);
    rightFlankGeo.rotateZ(-0.42);
    rightFlankGeo.translate(0.98, -0.45, -0.01);

    const mergedBridgesGeo = normalizePlanarBoxUVs(
      mergeCompatibleGeometries([upperBridgeGeo, leftFlankGeo, rightFlankGeo]),
      0.65,
    );
    upperBridgeGeo.dispose();
    leftFlankGeo.dispose();
    rightFlankGeo.dispose();
    const bridgesMesh = new THREE.Mesh(mergedBridgesGeo, cotesShader.material);
    bridgesMesh.userData.isHero = true;
    layer1GearTrain.add(bridgesMesh);

    const barrelMesh = new THREE.Mesh(
      createGearGeometry(34, 0.56, 0.49, 0.16, 0.07, 6),
      rhodiumGearMat,
    );
    barrelMesh.position.set(0, 0.72, -0.06);
    barrelMesh.userData.isHero = true;
    layer1GearTrain.add(barrelMesh);



    const mainspringCoilMat = new THREE.MeshStandardMaterial({
      color: 0xd8b263,
      emissive: 0x3b2a0c,
      emissiveIntensity: 0.18,
      metalness: 0.94,
      roughness: 0.18,
    });
    const mainspringCoilMesh = new THREE.Mesh(
      createMainspringSpiralGeometry(6.2, 0.095, 0.41, 0.0135),
      mainspringCoilMat,
    );
    mainspringCoilMesh.position.set(0, 0.72, -0.082);
    layer1GearTrain.add(mainspringCoilMesh);

    const centerWheelMesh = new THREE.Mesh(
      createGearGeometry(30, 0.48, 0.41, 0.14, 0.055, 5),
      brassGearMat,
    );
    centerWheelMesh.position.set(0, 0, -0.085);
    centerWheelMesh.userData.isHero = true;
    layer1GearTrain.add(centerWheelMesh);

    const thirdWheelMesh = new THREE.Mesh(
      createGearGeometry(24, 0.39, 0.33, 0.11, 0.055, 5),
      brassGearMat,
    );
    thirdWheelMesh.position.set(0.68, 0.18, -0.05);
    thirdWheelMesh.userData.isHero = true;
    layer1GearTrain.add(thirdWheelMesh);

    const fourthWheelMesh = new THREE.Mesh(
      createGearGeometry(26, 0.41, 0.35, 0.12, 0.055, 5),
      rhodiumGearMat,
    );
    fourthWheelMesh.position.set(-0.68, 0.14, -0.045);
    fourthWheelMesh.userData.isHero = true;
    layer1GearTrain.add(fourthWheelMesh);

    // Column Wheel + 8 Pillars batched into 1 InstancedMesh!
    const columnWheelGroup = new THREE.Group();
    columnWheelGroup.position.set(0.84, -0.48, 0.01);
    const cwBase = new THREE.Mesh(
      createGearGeometry(16, 0.21, 0.16, 0.06, 0.035, 0),
      bluedScrewMat,
    );
    columnWheelGroup.add(cwBase);
    const cwPillarGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.08, 10);
    cwPillarGeo.rotateX(Math.PI / 2);
    const cwPillarsInstanced = new THREE.InstancedMesh(cwPillarGeo, bluedScrewMat, 8);
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI * 2) / 8;
      dummy.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.035);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      cwPillarsInstanced.setMatrixAt(i, dummy.matrix);
    }
    cwPillarsInstanced.instanceMatrix.needsUpdate = true;
    columnWheelGroup.add(cwPillarsInstanced);
    layer1GearTrain.add(columnWheelGroup);

    // 7 Synthetic Ruby Chaton Jewels batched into 2 InstancedMeshes (2 draw calls instead of 14!)
    const chatonSpecs: Array<[number, number, number, number]> = [
      [0, 0.72, 0.035, 0.072],
      [0.68, 0.18, 0.025, 0.062],
      [-0.68, 0.14, 0.025, 0.062],
      [-0.96, -0.45, 0.03, 0.052],
      [0.96, -0.45, 0.03, 0.052],
      [-0.52, 0.78, 0.035, 0.048],
      [0.52, 0.78, 0.035, 0.048],
    ];
    const unitChatonGeo = new THREE.TorusGeometry(1.18, 0.28, 8, 18);
    const unitRubyGeo = new THREE.CylinderGeometry(1.0, 0.85, 0.7, 16);
    unitRubyGeo.rotateX(Math.PI / 2);
    const chatonsInstanced = new THREE.InstancedMesh(unitChatonGeo, brassGearMat, chatonSpecs.length);
    const rubiesInstanced = new THREE.InstancedMesh(unitRubyGeo, rubyJewelMat, chatonSpecs.length);
    chatonSpecs.forEach(([cx, cy, cz, cr], idx) => {
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(cr);
      dummy.updateMatrix();
      chatonsInstanced.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(cx, cy, cz + 0.006);
      dummy.scale.set(cr, cr, 0.065);
      dummy.updateMatrix();
      rubiesInstanced.setMatrixAt(idx, dummy.matrix);
    });
    chatonsInstanced.instanceMatrix.needsUpdate = true;
    rubiesInstanced.instanceMatrix.needsUpdate = true;
    layer1GearTrain.add(chatonsInstanced, rubiesInstanced);

    // 6 Bridge Screws batched into 1 InstancedMesh (1 draw call!)
    const screwCoords: Array<[number, number, number]> = [
      [-1.08, 0.42, 0.04],
      [1.08, 0.42, 0.04],
      [-0.78, 0.94, 0.04],
      [0.78, 0.94, 0.04],
      [-1.12, -0.68, 0.035],
      [1.12, -0.68, 0.035],
    ];
    const microScrewGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.03, 14);
    microScrewGeo.rotateX(Math.PI / 2);
    const bridgeScrewsInstanced = new THREE.InstancedMesh(microScrewGeo, bluedScrewMat, screwCoords.length);
    screwCoords.forEach(([sx, sy, sz], idx) => {
      dummy.position.set(sx, sy, sz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bridgeScrewsInstanced.setMatrixAt(idx, dummy.matrix);
    });
    bridgeScrewsInstanced.instanceMatrix.needsUpdate = true;
    layer1GearTrain.add(bridgeScrewsInstanced);

    // ========================================================================
    // LAYER 2: 60-SECOND FLYING TOURBILLON CAGE AT 6 O'CLOCK!
    // ========================================================================
    const tourbillonAnchor = new THREE.Group();
    tourbillonAnchor.position.set(0, -0.78, 0.04);
    layer2Tourbillon.add(tourbillonAnchor);

    const tourbFrameRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.042, 12, 40),
      dialAccentMat,
    );
    tourbFrameRing.userData.isHero = true;
    tourbillonAnchor.add(tourbFrameRing);

    const tourbillonCageGroup = new THREE.Group();
    tourbillonAnchor.add(tourbillonCageGroup);

    // Merge upper/lower cage rims + top arms into 1 rhodium geometry & bot arms + pillars into 1 brass geometry!
    const rhodiumCageGeos: THREE.BufferGeometry[] = [];
    const brassCageGeos: THREE.BufferGeometry[] = [];

    const uRim = new THREE.TorusGeometry(0.46, 0.026, 10, 36);
    uRim.translate(0, 0, 0.075);
    const lRim = new THREE.TorusGeometry(0.46, 0.026, 10, 36);
    lRim.translate(0, 0, -0.075);
    rhodiumCageGeos.push(uRim, lRim);

    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI * 2) / 3;
      const armTop = new THREE.BoxGeometry(0.44, 0.044, 0.022);
      armTop.rotateZ(a);
      armTop.translate(Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.082);
      rhodiumCageGeos.push(armTop);

      const armBot = new THREE.BoxGeometry(0.44, 0.044, 0.022);
      armBot.rotateZ(a);
      armBot.translate(Math.cos(a) * 0.22, Math.sin(a) * 0.22, -0.082);
      brassCageGeos.push(armBot);

      const pillar = new THREE.CylinderGeometry(0.02, 0.02, 0.16, 10);
      pillar.rotateX(Math.PI / 2);
      pillar.translate(Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0);
      brassCageGeos.push(pillar);
    }

    const mergedRhodiumCage = mergeCompatibleGeometries(rhodiumCageGeos);
    rhodiumCageGeos.forEach((g) => g.dispose());
    const mergedBrassCage = mergeCompatibleGeometries(brassCageGeos);
    brassCageGeos.forEach((g) => g.dispose());

    const rhodiumCageMesh = new THREE.Mesh(mergedRhodiumCage, rhodiumGearMat);
    rhodiumCageMesh.userData.isHero = true;
    const brassCageMesh = new THREE.Mesh(mergedBrassCage, brassGearMat);
    brassCageMesh.userData.isHero = true;
    tourbillonCageGroup.add(rhodiumCageMesh, brassCageMesh);

    const cagePointer = new THREE.Mesh(
      new THREE.ConeGeometry(0.045, 0.14, 4),
      bluedScrewMat,
    );
    cagePointer.position.set(0, 0.49, 0.095);
    tourbillonCageGroup.add(cagePointer);

    const cageLumeDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 12, 12),
      lumeShader.material,
    );
    cageLumeDot.position.set(0, 0.51, 0.105);
    tourbillonCageGroup.add(cageLumeDot);

    const cageRuby = new THREE.Mesh(
      new THREE.CylinderGeometry(0.092, 0.078, 0.048, 16),
      rubyJewelMat,
    );
    cageRuby.rotation.x = Math.PI / 2;
    cageRuby.position.z = 0.096;
    tourbillonCageGroup.add(cageRuby);

    // Oscillating 4Hz / 5Hz Balance Wheel inside Tourbillon Cage
    const balanceWheelGroup = new THREE.Group();
    balanceWheelGroup.position.z = 0.015;
    tourbillonCageGroup.add(balanceWheelGroup);

    const bRim = new THREE.TorusGeometry(0.36, 0.028, 10, 36);
    const bBar = new THREE.BoxGeometry(0.7, 0.035, 0.02);
    const mergedBalanceGeo = mergeCompatibleGeometries([bRim, bBar]);
    bRim.dispose();
    bBar.dispose();
    const balanceWheelMesh = new THREE.Mesh(mergedBalanceGeo, brassGearMat);
    balanceWheelMesh.userData.isHero = true;
    balanceWheelGroup.add(balanceWheelMesh);

    const weightGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.045, 10);
    const weightsInstanced = new THREE.InstancedMesh(weightGeo, dialAccentMat, 6);
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI * 2) / 6;
      dummy.position.set(Math.cos(a) * 0.39, Math.sin(a) * 0.39, 0);
      dummy.rotation.set(0, 0, a);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      weightsInstanced.setMatrixAt(i, dummy.matrix);
    }
    weightsInstanced.instanceMatrix.needsUpdate = true;
    balanceWheelGroup.add(weightsInstanced);

    const nivaroxHairspringMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x000000,
      emissiveIntensity: 0,
      metalness: 0.9,
      roughness: 0.16,
    });
    const siliconHairspringMat = new THREE.MeshStandardMaterial({
      color: 0x6366f1,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.45,
      metalness: 0.72,
      roughness: 0.12,
    });

    const hairspringMesh = new THREE.Mesh(
      createBreguetHairspringGeometry(4.5, 0.055, 0.25, 0.0085),
      nivaroxHairspringMat,
    );
    hairspringMesh.position.z = 0.038;
    tourbillonCageGroup.add(hairspringMesh);

    const tourbMagneticAuraMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const tourbMagneticAuraRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.026, 8, 36),
      tourbMagneticAuraMat,
    );
    tourbMagneticAuraRing.position.z = 0.05;
    tourbMagneticAuraRing.userData.isTransparentOverlay = true;
    tourbillonAnchor.add(tourbMagneticAuraRing);

    const escapeWheelMesh = new THREE.Mesh(
      createGearGeometry(15, 0.23, 0.16, 0.06, 0.024, 3),
      brassGearMat,
    );
    escapeWheelMesh.position.set(0.14, 0.08, -0.045);
    tourbillonCageGroup.add(escapeWheelMesh);

    // ========================================================================
    // LAYER 3: SKELETON DIAL, BATON INDICES & SUPERLUMINOVA GLSL
    // ========================================================================
    const chapterRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.52, 0.065, 12, 48),
      plateMat,
    );
    chapterRing.position.z = 0.12;
    chapterRing.userData.isHero = true;
    layer3SkeletonDial.add(chapterRing);

    // 60 Minute Hash Marks batched into 2 InstancedMeshes (`12` hour + `48` minute = 2 draw calls!)
    const tickGeo = new THREE.BoxGeometry(0.016, 0.065, 0.015);
    const hourTicksInstanced = new THREE.InstancedMesh(tickGeo, dialAccentMat, 12);
    const minTicksInstanced = new THREE.InstancedMesh(tickGeo, titaniumScrewMat, 48);
    let hTickIdx = 0;
    let mTickIdx = 0;
    for (let i = 0; i < 60; i += 1) {
      const a = (i * Math.PI * 2) / 60;
      const isHour = i % 5 === 0;
      dummy.position.set(Math.sin(a) * 1.46, Math.cos(a) * 1.46, 0.145);
      dummy.rotation.set(0, 0, -a);
      dummy.scale.set(isHour ? 1.5 : 0.85, isHour ? 1.35 : 0.8, 1);
      dummy.updateMatrix();
      if (isHour) hourTicksInstanced.setMatrixAt(hTickIdx++, dummy.matrix);
      else minTicksInstanced.setMatrixAt(mTickIdx++, dummy.matrix);
    }
    hourTicksInstanced.instanceMatrix.needsUpdate = true;
    minTicksInstanced.instanceMatrix.needsUpdate = true;
    layer3SkeletonDial.add(hourTicksInstanced, minTicksInstanced);

    // 12 Applied Baton Indices + SuperLumiNovaNightGLSL Inlays batched into 2 InstancedMeshes!
    const batonBaseGeo = new THREE.BoxGeometry(1, 1, 0.045);
    const lumeBaseGeo = new THREE.BoxGeometry(1, 1, 0.022);
    const batonSpecs: Array<{ x: number; y: number; rotZ: number; bw: number; bh: number; lw: number; lh: number }> = [];
    for (let h = 0; h < 12; h += 1) {
      if (h === 6) {
        batonSpecs.push({ x: 0, y: -1.43, rotZ: 0, bw: 0.08, bh: 0.11, lw: 0.04, lh: 0.07 });
        continue;
      }
      const a = (h * Math.PI * 2) / 12;
      const isTwelve = h === 0;
      const offsets = isTwelve ? [-0.062, 0.062] : [0];
      offsets.forEach((offX) => {
        const cosA = Math.cos(-a);
        const sinA = Math.sin(-a);
        const lx = offX * cosA - 1.29 * sinA;
        const ly = offX * sinA + 1.29 * cosA;
        batonSpecs.push({
          x: lx,
          y: ly,
          rotZ: -a,
          bw: isTwelve ? 0.075 : 0.09,
          bh: 0.28,
          lw: isTwelve ? 0.036 : 0.044,
          lh: 0.21,
        });
      });
    }
    const batonsInstanced = new THREE.InstancedMesh(batonBaseGeo, dialAccentMat, batonSpecs.length);
    const batonLumesInstanced = new THREE.InstancedMesh(lumeBaseGeo, lumeShader.material, batonSpecs.length);
    batonSpecs.forEach((sp, idx) => {
      dummy.position.set(sp.x, sp.y, 0.155);
      dummy.rotation.set(0, 0, sp.rotZ);
      dummy.scale.set(sp.bw, sp.bh, 1);
      dummy.updateMatrix();
      batonsInstanced.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(sp.x, sp.y, 0.178);
      dummy.scale.set(sp.lw, sp.lh, 1);
      dummy.updateMatrix();
      batonLumesInstanced.setMatrixAt(idx, dummy.matrix);
    });
    batonsInstanced.instanceMatrix.needsUpdate = true;
    batonLumesInstanced.instanceMatrix.needsUpdate = true;
    layer3SkeletonDial.add(batonsInstanced, batonLumesInstanced);

    // Merged Skeleton Dial Struts with CotesDeGeneveGuillocheGLSL (1 draw call!)
    const sLeft = new THREE.BoxGeometry(0.085, 1.25, 0.03);
    sLeft.rotateZ(Math.PI / 2);
    sLeft.translate(-0.68, 0, 0.105);
    const sRight = new THREE.BoxGeometry(0.085, 1.25, 0.03);
    sRight.rotateZ(Math.PI / 2);
    sRight.translate(0.68, 0, 0.105);
    const mergedStrutsGeo = normalizePlanarBoxUVs(mergeCompatibleGeometries([sLeft, sRight]), 0.65);
    sLeft.dispose();
    sRight.dispose();
    const dialStrutsMesh = new THREE.Mesh(mergedStrutsGeo, cotesShader.material);
    dialStrutsMesh.userData.isHero = true;
    layer3SkeletonDial.add(dialStrutsMesh);

    // 9H & 3H Subdial Rings merged into 1 geometry (1 draw call!)
    const prRingGeo = new THREE.TorusGeometry(0.32, 0.024, 10, 32);
    prRingGeo.translate(-0.84, 0.04, 0.13);
    const chRingGeo = new THREE.TorusGeometry(0.32, 0.024, 10, 32);
    chRingGeo.translate(0.84, 0.04, 0.13);
    const mergedSubRingsGeo = mergeCompatibleGeometries([prRingGeo, chRingGeo]);
    prRingGeo.dispose();
    chRingGeo.dispose();
    const subRingsMesh = new THREE.Mesh(mergedSubRingsGeo, dialAccentMat);
    subRingsMesh.userData.isHero = true;
    layer3SkeletonDial.add(subRingsMesh);

    const prLowArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.018, 8, 16, Math.PI * 0.45),
      rubyJewelMat,
    );
    prLowArc.position.set(-0.84, 0.04, 0.138);
    prLowArc.rotation.z = -Math.PI * 0.85;
    layer3SkeletonDial.add(prLowArc);

    const perpetualDiscGroup = new THREE.Group();
    perpetualDiscGroup.position.set(0, 0.68, 0.125);
    const moonBackdrop = new THREE.Mesh(new THREE.CircleGeometry(0.28, 28), bluedScrewMat);
    const moonGold = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), brassGearMat);
    moonGold.position.set(0.07, 0.05, 0.008);
    const moonRing = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.02, 8, 28), dialAccentMat);
    perpetualDiscGroup.add(moonBackdrop, moonGold, moonRing);
    layer3SkeletonDial.add(perpetualDiscGroup);

    // ========================================================================
    // LAYER 4: FACETED DAUPHINE HANDS (WITH SUPERLUMINOVA GLSL) & CHRONO SWEEP
    // ========================================================================
    const hourHandPivot = new THREE.Group();
    hourHandPivot.position.z = 0.21;
    const hourBlade = new THREE.Mesh(
      createWatchHandGeometry(0.86, 0.18, 0.095, 0.026),
      dialAccentMat,
    );
    hourBlade.userData.isHero = true;
    const hourLume = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.56, 0.016),
      lumeShader.material,
    );
    hourLume.position.set(0, 0.44, 0.018);
    hourHandPivot.add(hourBlade, hourLume);
    layer4Hands.add(hourHandPivot);

    const minuteHandPivot = new THREE.Group();
    minuteHandPivot.position.z = 0.255;
    const minuteBlade = new THREE.Mesh(
      createWatchHandGeometry(1.26, 0.22, 0.078, 0.024),
      dialAccentMat,
    );
    minuteBlade.userData.isHero = true;
    const minuteLume = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.88, 0.016),
      lumeShader.material,
    );
    minuteLume.position.set(0, 0.64, 0.018);
    minuteHandPivot.add(minuteBlade, minuteLume);
    layer4Hands.add(minuteHandPivot);

    const chronoSecondsPivot = new THREE.Group();
    chronoSecondsPivot.position.z = 0.295;
    const cShaft = new THREE.BoxGeometry(0.024, 1.62, 0.016);
    cShaft.translate(0, 0.52, 0);
    const cTip = new THREE.ConeGeometry(0.052, 0.15, 4);
    cTip.translate(0, 1.35, 0);
    const cTail = new THREE.TorusGeometry(0.075, 0.018, 8, 18);
    cTail.translate(0, -0.34, 0);
    const mergedChronoHandGeo = mergeCompatibleGeometries([cShaft, cTip, cTail]);
    cShaft.dispose();
    cTip.dispose();
    cTail.dispose();
    const chronoHandMesh = new THREE.Mesh(mergedChronoHandGeo, chronoHandMat);
    chronoSecondsPivot.add(chronoHandMesh);
    layer4Hands.add(chronoSecondsPivot);

    const rattrapanteHandPivot = new THREE.Group();
    rattrapanteHandPivot.position.z = 0.28;
    const rattShaft = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 1.54, 0.014),
      bluedScrewMat,
    );
    rattShaft.position.y = 0.48;
    rattrapanteHandPivot.add(rattShaft);
    layer4Hands.add(rattrapanteHandPivot);

    const powerReserveNeedlePivot = new THREE.Group();
    powerReserveNeedlePivot.position.set(-0.84, 0.04, 0.175);
    powerReserveNeedlePivot.add(
      new THREE.Mesh(createWatchHandGeometry(0.24, 0.06, 0.028, 0.015), chronoHandMat),
    );
    layer4Hands.add(powerReserveNeedlePivot);

    const chronoMinutesPivot = new THREE.Group();
    chronoMinutesPivot.position.set(0.84, 0.04, 0.175);
    chronoMinutesPivot.add(
      new THREE.Mesh(createWatchHandGeometry(0.24, 0.06, 0.028, 0.015), dialAccentMat),
    );
    layer4Hands.add(chronoMinutesPivot);

    const centerCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.11, 0.11, 20),
      dialAccentMat,
    );
    centerCap.rotation.x = Math.PI / 2;
    centerCap.position.z = 0.27;
    centerCap.userData.isHero = true;
    layer4Hands.add(centerCap);

    // ========================================================================
    // LAYER 5: SCULPTED OCTAGONAL BEZEL + 8 INSTANCED TITANIUM SCREWS
    // ========================================================================
    const bezelGeo = createOctagonalRingGeometry(1.98, 1.54, 0.18, 0.045);
    const bezelMesh = new THREE.Mesh(bezelGeo, bezelMetalMat);
    bezelMesh.position.z = 0.24;
    bezelMesh.castShadow = true;
    bezelMesh.userData.isHero = true;
    layer5Bezel.add(bezelMesh);

    const bezelScrewGeo = new THREE.CylinderGeometry(0.092, 0.092, 0.04, 16);
    bezelScrewGeo.rotateX(Math.PI / 2);
    const bezelSlotGeo = new THREE.BoxGeometry(0.145, 0.024, 0.048);
    const slotDarkMat = new THREE.MeshBasicMaterial({ color: 0x101319 });
    const bezelScrewsInstanced = new THREE.InstancedMesh(bezelScrewGeo, titaniumScrewMat, 8);
    const bezelSlotsInstanced = new THREE.InstancedMesh(bezelSlotGeo, slotDarkMat, 8);
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI * 2) / 8 + Math.PI / 8;
      const sx = Math.cos(a) * 1.75;
      const sy = Math.sin(a) * 1.75 * 1.032;
      dummy.position.set(sx, sy, 0.355);
      dummy.rotation.set(0, 0, a);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bezelScrewsInstanced.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sx, sy, 0.361);
      dummy.updateMatrix();
      bezelSlotsInstanced.setMatrixAt(i, dummy.matrix);
    }
    bezelScrewsInstanced.instanceMatrix.needsUpdate = true;
    bezelSlotsInstanced.instanceMatrix.needsUpdate = true;
    layer5Bezel.add(bezelScrewsInstanced, bezelSlotsInstanced);

    // ========================================================================
    // LAYER 6: DOMED SAPPHIRE CRYSTAL (SAPPHIRE CRYSTAL AR GLSL)
    // ========================================================================
    const sapphireDome = new THREE.Mesh(
      createSapphireDomeGeometry(1.62, 0.22),
      sapphireShader.material,
    );
    sapphireDome.position.z = 0.34;
    sapphireDome.userData.isTransparentOverlay = true;
    layer6Sapphire.add(sapphireDome);



    // ========================================================================
    // DYNAMIC APPEARANCE & LIGHTING SYNCHRONIZATION
    // ========================================================================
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

      caseMetalMat.color.set(metal.hex);
      caseMetalMat.metalness = metal.metalness;
      caseMetalMat.roughness = metal.roughness;
      caseMetalMat.map = metal.isForgedCarbon ? forgedCarbonTex : null;
      caseMetalMat.needsUpdate = true;

      bezelMetalMat.color.set(metal.bezelHex);
      bezelMetalMat.metalness = metal.metalness;
      bezelMetalMat.roughness = Math.max(0.12, metal.roughness - 0.03);
      bezelMetalMat.map = metal.isForgedCarbon ? forgedCarbonTex : null;
      bezelMetalMat.needsUpdate = true;

      plateMat.color.set(dial.plateHex);
      dialAccentMat.color.set(dial.accentHex);

      cotesShader.setAppearance({
        bridgeHex: dial.bridgeHex,
        accentHex: dial.accentHex,
        lumeNight: isLume,
        daylightSalon: isDaylight,
      });
      sapphireShader.setLighting(isLume, isDaylight);
      lumeShader.update({
        lumeHex: dial.lumeHex,
        lumeNight: isLume,
        timeSec: 0,
      });

      bridgeScrewsInstanced.material = dial.bluedScrews ? bluedScrewMat : titaniumScrewMat;

      perpetualDiscGroup.visible = calibre.hasPerpetualCalendar;
      rattrapanteHandPivot.visible = calibre.hasSplitChronograph;

      const isBracelet = strap.style === 'bracelet';
      strapMainMat.color.set(isBracelet ? metal.hex : strap.hex);
      strapMainMat.metalness = isBracelet ? 0.92 : strap.style === 'rubber' ? 0.12 : 0.06;
      strapMainMat.roughness = isBracelet
        ? 0.25
        : strap.style === 'alcantara'
          ? 0.92
          : strap.style === 'rubber'
            ? 0.58
            : 0.72;
      strapMainMat.bumpMap = strap.style === 'alligator' ? leatherBumpTex : null;
      strapMainMat.needsUpdate = true;

      strapStitchMat.color.set(strap.stitchHex);
      strapStitchesInstanced.visible = !isBracelet;
      braceletMidLinksInstanced.visible = isBracelet;

      if (casebackTexture) {
        casebackTexture.dispose();
      }
      casebackTexture = createCasebackTexture({
        calibreCode: calibre.code,
        jewels: calibre.jewels,
        waterResistanceM: calibre.waterResistanceM,
        metalHex: metal.hex,
        engraving: cfg.engraving,
        serialNumber: cfg.serialNumber,
        isDarkMetal: Boolean(metal.isForgedCarbon),
      });
      casebackMat.map = casebackTexture;
      casebackMat.needsUpdate = true;

      if (isLume) {
        coveDome.setAtmosphere('lume');
        rubyJewelMat.emissiveIntensity = 1.65;
        hemiLight.intensity = 0.14;
        keyLight.intensity = 0.34;
        fillLight.intensity = 0.26;
        rimLight.intensity = 0.85;
        renderer.toneMappingExposure = 1.06;
      } else if (isDaylight) {
        coveDome.setAtmosphere('daylight');
        rubyJewelMat.emissiveIntensity = 0.38;
        hemiLight.intensity = 1.18;
        keyLight.intensity = 2.85;
        fillLight.intensity = 1.55;
        rimLight.intensity = 1.65;
        renderer.toneMappingExposure = 1.28;
      } else {
        coveDome.setAtmosphere(currentTheme === 'dark' ? 'nocturne' : 'salon');
        rubyJewelMat.emissiveIntensity = 0.45;
        hemiLight.intensity = currentTheme === 'light' ? 0.74 : 0.62;
        keyLight.intensity = currentTheme === 'light' ? 2.42 : 2.22;
        fillLight.intensity = 1.18;
        rimLight.intensity = 1.45;
        renderer.toneMappingExposure = currentTheme === 'light' ? 1.2 : 1.14;
      }

      invalidateShadows();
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
      invalidateShadows();
    };

    const setPausedState = (paused: boolean) => {
      telemetryGuard.setPaused(paused);
    };

    sceneUpdaterRef.current = {
      applyAppearance,
      setCameraGoal,
      setPausedState,
      invalidateShadows,
    };

    applyAppearance(
      livePropsRef.current.config,
      livePropsRef.current.lumeNight,
      livePropsRef.current.daylightSalon,
      livePropsRef.current.theme,
    );
    if (livePropsRef.current.magnetLabActive) {
      setCameraGoal(livePropsRef.current.cameraPreset, true);
    }

    // ========================================================================
    // RULE 13: 5-RAY FRUSTUM STENCIL HERO LINE-OF-SIGHT VERIFIER
    // ========================================================================
    const losRaycaster = new THREE.Raycaster();
    const losHeroCenter = new THREE.Vector3(0, -0.05, 0);
    const losRight = new THREE.Vector3();
    const losUp = new THREE.Vector3();
    const losTarget = new THREE.Vector3();
    const losDir = new THREE.Vector3();

    const evaluateHeroLineOfSight = (): { ratio: number; clear: boolean } => {
      scene.updateMatrixWorld(false);
      camera.updateMatrixWorld(false);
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
        losDir.copy(losTarget).sub(camera.position).normalize();
        losRaycaster.set(camera.position, losDir);
        const hits = losRaycaster.intersectObjects(scene.children, true);

        let rayClear = true;
        for (let k = 0; k < hits.length; k += 1) {
          const obj = hits[k].object;
          if (!obj.visible || obj === coveDome.mesh) continue;
          let hiddenAncestor = false;
          let p: THREE.Object3D | null = obj.parent;
          while (p) {
            if (!p.visible) {
              hiddenAncestor = true;
              break;
            }
            p = p.parent;
          }
          if (hiddenAncestor) continue;
          if (obj.userData?.isTransparentOverlay) continue;
          const mat = (obj as THREE.Mesh).material;
          if (mat && !Array.isArray(mat) && mat.transparent && mat.opacity < 0.5) continue;

          // First opaque hit along the ray: check if part of watchRoot / hero assembly
          let isWatchPart = Boolean(obj.userData?.isHero);
          let cur: THREE.Object3D | null = obj;
          while (cur && !isWatchPart) {
            if (cur === watchRoot) isWatchPart = true;
            cur = cur.parent;
          }
          rayClear = isWatchPart;
          break;
        }
        if (rayClear) clearHits += 1;
      }

      const ratio = clearHits / 5;
      return { ratio, clear: clearHits >= 4 };
    };

    const publishRuntimeTelemetry = (forceDisposed = false) => {
      const snap = telemetryGuard.getSnapshot();
      // Strict contract: only publish live metrics after sampleCount >= 1 (except final dispose snapshot)
      if (!forceDisposed && snap.sampleCount < 1) return;

      const uniqueShaders = new Set<string>();
      const uniqueTextures = new Set<string>();
      let walkedTris = 0;
      let hasShadowCaster = false;

      if (scene.environment instanceof THREE.Texture) {
        uniqueTextures.add(scene.environment.uuid);
      }

      scene.traverse((obj) => {
        if (!obj.visible) return;
        if (obj instanceof THREE.Light && obj.castShadow) {
          hasShadowCaster = true;
        }
        if (obj instanceof THREE.Mesh) {
          if (obj.castShadow || obj.receiveShadow) hasShadowCaster = true;
          const gTris = countGeometryTris(obj.geometry);
          walkedTris += obj instanceof THREE.InstancedMesh ? gTris * obj.count : gTris;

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

      const los = forceDisposed ? { ratio: 1, clear: true } : evaluateHeroLineOfSight();
      const infoTris = renderer.info.render.triangles;
      const infoCalls = renderer.info.render.calls;

      if (typeof window !== 'undefined') {
        window.__TVT_STAGE_METRICS__ = {
          mode: 'threejs',
          sceneHasEnvironment: scene.environment !== null,
          totalTriangles: infoTris > 0 ? infoTris : walkedTris,
          drawCalls: infoCalls,
          activeCustomShaders: uniqueShaders.size,
          pbrTextureCount: uniqueTextures.size,
          hasShadows: renderer.shadowMap.enabled && hasShadowCaster,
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

    // ========================================================================
    // DIRECT 3D RAYCAST + ORBIT + RULE 12 MODIFIER-GATED WHEEL ZOOM
    // ========================================================================
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const watchHitMeshes: THREE.Object3D[] = [crownHitMesh, ...pusherHitMeshes];

    type DragMode = 'none' | 'orbit' | 'crown' | 'magnet' | 'pusher-top' | 'pusher-bottom';
    let dragMode: DragMode = 'none';
    let hoveredTarget: InteractiveTargetId | null = null;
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
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const targets = livePropsRef.current.magnetLabActive
        ? [magnetAssembly.hitMesh, ...watchHitMeshes]
        : watchHitMeshes;
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length === 0) return null;
      return (hits[0].object.userData.interactiveId as InteractiveTargetId | undefined) ?? null;
    };

    const updateCursor = (target: InteractiveTargetId | null, activeDrag: DragMode) => {
      if (activeDrag === 'magnet' || target === 'magnet') {
        renderer.domElement.style.cursor = 'ew-resize';
      } else if (activeDrag === 'crown' || target === 'crown') {
        renderer.domElement.style.cursor = 'ns-resize';
      } else if (target === 'pusher-top' || target === 'pusher-bottom') {
        renderer.domElement.style.cursor = 'pointer';
      } else if (activeDrag === 'orbit') {
        renderer.domElement.style.cursor = 'grabbing';
      } else {
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const onPointerDown = (e: PointerEvent) => {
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
      else dragMode = 'orbit';

      updateCursor(hit, dragMode);
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (dragMode === 'none') {
        const hit = raycastInteractive(e.clientX, e.clientY);
        hoveredTarget = hit;
        updateCursor(hit, 'none');
        livePropsRef.current.onHoverTargetChange?.(
          hit ? { target: hit, x: e.clientX - rect.left, y: e.clientY - rect.top } : null,
        );
        return;
      }

      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (dragMode === 'orbit') {
        orbitTargetYaw += dx * 0.0085;
        orbitTargetPitch = Math.max(-0.95, Math.min(0.95, orbitTargetPitch + dy * 0.0075));
      } else if (dragMode === 'crown') {
        crownGroup.rotation.x -= dy * 0.065;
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
      if (dragMode === 'none') {
        hoveredTarget = null;
        livePropsRef.current.onHoverTargetChange?.(null);
      }
    };

    // Rule 12: NEVER call e.preventDefault() on bare mouse wheel!
    // Zoom ONLY when Ctrl, Meta, or Alt modifier is held.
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

    // Dirty-guarded resize (Rule 5 & Rule 10)
    let lastW = -1;
    let lastH = -1;
    let lastDpr = -1;

    const handleResize = () => {
      const w = Math.max(1, Math.floor(container.clientWidth || 960));
      const h = Math.max(1, Math.floor(container.clientHeight || 600));
      const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      const dpr = isSoftware ? Math.min(nativeDpr, 0.85) : Math.min(nativeDpr, 2.0);
      if (w === lastW && h === lastH && dpr === lastDpr) return;
      lastW = w;
      lastH = h;
      lastDpr = dpr;

      const aspect = w / h;
      camera.aspect = aspect;
      camera.fov = aspect < 0.9 ? 52 : 35;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      invalidateShadows();
    };
    handleResize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    ro?.observe(container);
    window.addEventListener('resize', handleResize);

    // Lifecycle + Non-Blocking WebGL2 fenceSync + SwiftShader Yielder (Rules 9, 10, 11, 14)
    let isVisible = true;
    let isDisposed = false;
    let rafId = 0;
    let paceTimerId = 0;
    let activeFence: WebGLSync | null = null;
    let activeFenceCreatedAt = 0;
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
      if (!shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) return;

      if (isSoftware) {
        const snap = telemetryGuard.getSnapshot();
        if (snap.sampleCount < 2) {
          rafId = window.requestAnimationFrame(animate);
        } else {
          paceTimerId = window.setTimeout(() => {
            paceTimerId = 0;
            if (!isDisposed && shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) {
              rafId = window.requestAnimationFrame(animate);
            }
          }, 82);
        }
      } else if (renderedFramesCount >= 0) {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const animate = (now: number) => {
      rafId = 0;
      if (isDisposed || !shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) {
        return;
      }

      // Non-blocking WebGL2 fenceSync guard: never queue another frame if GPU/SwiftShader hasn't retired the last!
      if (gl2 && activeFence !== null) {
        const fenceAgeMs = performance.now() - activeFenceCreatedAt;
        const status = gl2.clientWaitSync(activeFence, 0, 0);
        if (status === gl2.TIMEOUT_EXPIRED && fenceAgeMs < 160) {
          rafId = window.requestAnimationFrame(animate);
          return;
        }
        gl2.deleteSync(activeFence);
        activeFence = null;
      }

      const dt = clampFrameDelta(now, lastTimestamp, 0.05);
      lastTimestamp = now;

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
        crownGroup.rotation.x += deltaWind * 1.4;
        pulse.windVelocity *= Math.pow(0.08, dt);
      }

      pulse.topPusherDepress =
        pulse.topPusherDepress > 0.005 ? pulse.topPusherDepress * Math.pow(0.015, dt) : 0;
      pulse.bottomPusherDepress =
        pulse.bottomPusherDepress > 0.005 ? pulse.bottomPusherDepress * Math.pow(0.015, dt) : 0;
      topPusherPiston.position.x = -pulse.topPusherDepress * 0.11;
      bottomPusherPiston.position.x = -pulse.bottomPusherDepress * 0.11;

      columnWheelGroup.rotation.z +=
        (pulse.columnWheelStep - columnWheelGroup.rotation.z) * Math.min(1, dt * 12);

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
      const targetHairspringMat = isSilicon ? siliconHairspringMat : nivaroxHairspringMat;
      if (hairspringMesh.material !== targetHairspringMat) {
        hairspringMesh.material = targetHairspringMat;
      }

      tourbillonCageGroup.rotation.z = angles.tourbillonCageRad;
      const spasm = props.isMagnetized ? props.magneticSpasmIntensity : 0;
      if (spasm > 0.02 && props.powerReserveHours > 0.1) {
        const chaoticBurst =
          Math.sin(realOscTime * 46) * 0.24 +
          Math.sin(realOscTime * 97) * 0.15 +
          Math.cos(realOscTime * 131) * 0.09;
        balanceWheelGroup.rotation.z =
          oscAngles.balanceWheelRad * (1 - spasm * 0.36) + chaoticBurst * spasm;
        const spasmScale =
          oscAngles.hairspringScale + Math.sin(realOscTime * 79) * 0.055 * spasm;
        hairspringMesh.scale.set(spasmScale, spasmScale, 1);
        hairspringMesh.rotation.z = Math.sin(realOscTime * 61) * 0.28 * spasm;
        nivaroxHairspringMat.emissive.setHex(0xe11d48);
        nivaroxHairspringMat.emissiveIntensity =
          0.25 + 0.55 * spasm * (0.5 + 0.5 * Math.sin(realOscTime * 16));
      } else {
        balanceWheelGroup.rotation.z = oscAngles.balanceWheelRad;
        hairspringMesh.scale.set(oscAngles.hairspringScale, oscAngles.hairspringScale, 1);
        hairspringMesh.rotation.z = 0;
        nivaroxHairspringMat.emissiveIntensity = 0;
      }
      escapeWheelMesh.rotation.z = oscAngles.escapeWheelRad;

      if (props.magnetLabActive && props.isMagnetized) {
        tourbMagneticAuraMat.color.setHex(0xf43f5e);
        tourbMagneticAuraMat.opacity = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(realOscTime * 10));
      } else if (props.magnetLabActive && isSilicon && props.magneticFluxGauss >= 800) {
        tourbMagneticAuraMat.color.setHex(0x10b981);
        tourbMagneticAuraMat.opacity = 0.26 + 0.16 * Math.sin(realOscTime * 4);
      } else {
        tourbMagneticAuraMat.opacity = 0;
      }
      tourbMagneticAuraRing.visible = tourbMagneticAuraMat.opacity > 0.01;

      barrelMesh.rotation.z = angles.mainspringBarrelRad;
      smoothCoilTightness +=
        (props.mainspringCoilTightness - smoothCoilTightness) * Math.min(1, dt * 6.5);
      const coilScale = 1.04 - smoothCoilTightness * 0.24;
      mainspringCoilMesh.scale.set(coilScale, coilScale, 1);
      mainspringCoilMesh.rotation.z =
        angles.mainspringBarrelRad * 1.45 + smoothCoilTightness * Math.PI * 1.6;
      mainspringCoilMat.emissiveIntensity =
        0.16 + (pulse.windVelocity > 0.2 ? Math.min(0.65, pulse.windVelocity * 0.06) : 0);

      centerWheelMesh.rotation.z = angles.centerWheelRad;
      thirdWheelMesh.rotation.z = angles.thirdWheelRad;
      fourthWheelMesh.rotation.z = angles.fourthWheelRad;

      hourHandPivot.rotation.z = angles.hourHandRad;
      minuteHandPivot.rotation.z = angles.minuteHandRad;
      chronoSecondsPivot.rotation.z = angles.chronoSecondsRad;
      rattrapanteHandPivot.rotation.z = angles.chronoSecondsRad * 0.94;
      chronoMinutesPivot.rotation.z = angles.chronoMinutesRad;
      powerReserveNeedlePivot.rotation.z = angles.powerReserveNeedleRad;

      // Update SuperLumiNovaNightGLSL uniform
      const activeDial = getDialFinishById(props.config.dialFinishId);
      lumeShader.update({
        lumeHex: activeDial.lumeHex,
        lumeNight: props.lumeNight,
        timeSec: realOscTime,
      });

      const haloPulse = 0.24 + 0.16 * (0.5 + 0.5 * Math.sin(realOscTime * 2.8));
      crownHaloMat.opacity =
        hoveredTarget === 'crown' || dragMode === 'crown' ? 0.9 : haloPulse + 0.06;
      pusherHaloMats['pusher-top'].opacity =
        hoveredTarget === 'pusher-top' || pulse.topPusherDepress > 0.05 ? 0.9 : haloPulse;
      pusherHaloMats['pusher-bottom'].opacity =
        hoveredTarget === 'pusher-bottom' || pulse.bottomPusherDepress > 0.05 ? 0.9 : haloPulse;

      magnetAssembly.updateVisuals({
        active: props.magnetLabActive,
        distanceCm: props.magnetDistanceCm,
        fluxGauss: props.magneticFluxGauss,
        isMagnetized: props.isMagnetized,
        timeSec: realOscTime,
        dt,
        hovered: hoveredTarget === 'magnet' || dragMode === 'magnet',
      });

      smoothExplode += (props.explodeProgress - smoothExplode) * frameDamping(18.0, dt);
      layer6Sapphire.position.z = 2.85 * smoothExplode;
      layer5Bezel.position.z = 1.98 * smoothExplode;
      layer4Hands.position.z = 1.18 * smoothExplode;
      layer3SkeletonDial.position.z = 0.50 * smoothExplode;
      layer2Tourbillon.position.z = -0.10 * smoothExplode;
      layer1GearTrain.position.z = -0.95 * smoothExplode;
      layer0Case.position.z = -1.82 * smoothExplode;

      guideRingMat.opacity = smoothExplode > 0.05 ? Math.min(0.32, smoothExplode * 0.36) : 0;
      guideRingsInstanced.visible = guideRingMat.opacity > 0.01;
      const showRearBack = props.cameraPreset === 'caseback' || smoothExplode > 0.08;
      casebackRingMesh.visible = showRearBack;
      rearCrystal.visible = showRearBack;
      const layerZPositions = [
        layer0Case.position.z - 0.08,
        layer1GearTrain.position.z,
        layer2Tourbillon.position.z,
        layer3SkeletonDial.position.z,
        layer4Hands.position.z + 0.08,
        layer5Bezel.position.z + 0.06,
        layer6Sapphire.position.z + 0.24,
      ];
      const gz0 =
        props.focusedLayer && props.focusedLayer >= 1 && props.focusedLayer <= 7
          ? layerZPositions[props.focusedLayer - 1]
          : layer6Sapphire.position.z + 0.32;
      const gZs = [gz0, layer4Hands.position.z + 0.16, layer1GearTrain.position.z - 0.04, layer0Case.position.z - 0.12];
      for (let g = 0; g < 4; g += 1) {
        dummy.position.set(0, 0, gZs[g]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        guideRingsInstanced.setMatrixAt(g, dummy.matrix);
      }
      guideRingsInstanced.instanceMatrix.needsUpdate = true;

      // Grounded orbit rotation (zero mid-air bobbing!)
      const orbitAlpha = frameDamping(8.0, dt);
      orbitYaw += (orbitTargetYaw - orbitYaw) * orbitAlpha;
      orbitPitch += (orbitTargetPitch - orbitPitch) * orbitAlpha;
      const subtleTurn =
        dragMode !== 'none' || reducedMotion || props.movementPaused
          ? 0
          : Math.sin(realOscTime * 0.42) * 0.024;
      watchRoot.rotation.y = orbitYaw + subtleTurn;
      watchRoot.rotation.x = orbitPitch;
      watchRoot.position.y = 0.48 * smoothExplode;

      // Smoothly retract cradle when viewing Exhibition Back, and gently lower during Exploded Calibre
      const targetRetract =
        props.cameraPreset === 'caseback' ? 1.0 : Math.min(0.32, Math.max(0, (smoothExplode - 0.15) * 0.45));
      smoothRetractCradle += (targetRetract - smoothRetractCradle) * frameDamping(7.0, dt);
      strapPadsInstanced.visible = props.cameraPreset !== 'caseback' && smoothExplode < 0.35;
      claspMesh.visible = strapPadsInstanced.visible;
      if (!strapPadsInstanced.visible) {
        strapStitchesInstanced.visible = false;
        braceletMidLinksInstanced.visible = false;
      } else {
        const isBracelet = getStrapById(props.config.strapId).style === 'bracelet';
        strapStitchesInstanced.visible = !isBracelet;
        braceletMidLinksInstanced.visible = isBracelet;
      }

      benchAssembly.update({
        retractCradle: smoothRetractCradle,
        orbitYaw: watchRoot.rotation.y,
        orbitPitch: watchRoot.rotation.x,
        timeSec: realOscTime,
        fluxGauss: props.magneticFluxGauss,
        isMagnetized: props.isMagnetized,
        lumeNight: props.lumeNight,
        daylightSalon: props.daylightSalon,
      });

      const tiltDeg = Math.round(Math.min(90, (Math.hypot(orbitYaw, orbitPitch) / 1.1) * 90));
      if (Math.abs(tiltDeg - lastReportedTilt) >= 3) {
        lastReportedTilt = tiltDeg;
        props.onGravityTiltChange?.(tiltDeg);
      }

      // Smooth camera transition + modifier zoomScale
      const camAlpha = frameDamping(16.0, dt);
      const zScale = Math.max(0.68, Math.min(1.42, props.zoomScale ?? 1.0));
      camDesiredPos.copy(camGoal.pos).sub(camGoal.look).multiplyScalar(zScale).add(camGoal.look);
      camera.position.lerp(camDesiredPos, camAlpha);
      camCurrentLook.lerp(camGoal.look, camAlpha);
      camera.lookAt(camCurrentLook);

      renderer.render(scene, camera);

      // Synchronous 10x Loupe 2D drawImage right while backbuffer is valid (Rule 10!)
      props.postRenderHookRef?.current?.();

      if (gl2) {
        activeFence = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        activeFenceCreatedAt = performance.now();
        gl2.flush();
      }

      if (!props.movementPaused) {
        const recorded = telemetryGuard.endFrame(performance.now());
        if (recorded) {
          renderedFramesCount += 1;
          const snap = telemetryGuard.getSnapshot();
          if (snap.totalFramesRecorded <= 12 || snap.totalFramesRecorded % 6 === 0) {
            publishRuntimeTelemetry(false);
          }
        }
      }

      if (props.onTourbillonAnchorUpdate && now - lastAnchorReportMs > 220) {
        lastAnchorReportMs = now;
        tourbillonAnchor.getWorldPosition(tourbWorldPos);
        tourbWorldPos.project(camera);
        const w = container.clientWidth || 960;
        const h = container.clientHeight || 600;
        props.onTourbillonAnchorUpdate({
          x: (tourbWorldPos.x * 0.5 + 0.5) * w,
          y: (-tourbWorldPos.y * 0.5 + 0.5) * h,
        });
      }

      scheduleNextFrame();
    };

    const syncSchedule = () => {
      if (isDisposed) return;
      if (shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) {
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

    // Render crisp initial frame immediately on mount
    renderer.render(scene, camera);
    isMountedReady = true;
    syncSchedule();

    return () => {
      isDisposed = true;
      clearScheduledTick();
      if (gl2 && activeFence !== null) {
        gl2.deleteSync(activeFence);
        activeFence = null;
      }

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
      magnetAssembly.dispose();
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
      nivaroxHairspringMat.dispose();
      siliconHairspringMat.dispose();
      cotesShader.material.dispose();
      sapphireShader.material.dispose();
      lumeShader.material.dispose();
      casebackTexture?.dispose();
      genevaTex.dispose();
      forgedCarbonTex.dispose();
      leatherBumpTex.dispose();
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
}

export default TourbillonStage3D;
