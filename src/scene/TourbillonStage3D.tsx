import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  clampFrameDelta,
  createFpsTelemetrySampler,
  frameDamping,
  shouldRunRafLoop,
  subscribeReducedMotion,
  type FpsTelemetrySample,
} from '../utils/studioMotion';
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
import { createHorseshoeMagnetAssembly } from './magnetLab3D';
import {
  buildWatchAtelierEnvironment,
  createCotesDeGeneveTexture,
  createForgedCarbonTexture,
  createLeatherGrainTexture,
} from './watchEnvironment';

export type InteractiveTargetId = 'crown' | 'pusher-top' | 'pusher-bottom' | 'magnet';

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
  onDirectCrownWind?: (turns: number) => void;
  onDirectPusherTop?: () => void;
  onDirectPusherBottom?: () => void;
  onMagnetDistanceChange?: (distanceCm: number) => void;
  onHoverTargetChange?: (hover: StageHoverInfo | null) => void;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  onTourbillonAnchorUpdate?: (anchor: ProjectedAnchor2D) => void;
  onGravityTiltChange?: (tiltDeg: number) => void;
  onFpsTelemetry?: (sample: FpsTelemetrySample) => void;
}

interface CameraTargetState {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

const CAMERA_PRESETS: Record<CameraPresetId, { pos: [number, number, number]; look: [number, number, number] }> = {
  hero: { pos: [2.75, -1.05, 7.65], look: [0, -0.05, 0] },
  tourbillon: { pos: [0.35, -1.05, 2.85], look: [0, -0.78, 0.08] },
  crown: { pos: [6.4, -0.45, 2.75], look: [0.25, 0, 0] },
  caseback: { pos: [-0.95, -0.25, -7.9], look: [0, 0, -0.24] },
  exploded: { pos: [6.2, 1.85, 7.35], look: [0, -0.05, 0.25] },
  lume: { pos: [0.85, -0.35, 7.2], look: [0, -0.05, 0] },
  flatlay: { pos: [0, 0, 8.3], look: [0, 0, 0] },
};

const MAGNET_LAB_CAMERA: { pos: [number, number, number]; look: [number, number, number] } = {
  pos: [0.35, -0.35, 11.8],
  look: [0.22, -0.22, 0],
};

/**
 * Generates an extruded mechanical toothed gear with hollowed horological spokes.
 */
function createGearGeometry(
  teeth: number,
  outerR: number,
  rootR: number,
  hubR: number,
  thickness: number,
  spokes = 5,
): THREE.ExtrudeGeometry {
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

  // Hollowed spokes cutout windows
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

  // Center arbor hole
  const centerHole = new THREE.Path();
  centerHole.absarc(0, 0, Math.min(hubR * 0.45, 0.06), 0, Math.PI * 2, true);
  shape.holes.push(centerHole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.14,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -thickness / 2);
  return geo;
}

/**
 * Generates an octagonal/tonneau sculpted ring geometry (used for bezel & case mid-body).
 */
function createOctagonalRingGeometry(
  outerR: number,
  innerR: number,
  depth: number,
  bevelSize = 0.045,
): THREE.ExtrudeGeometry {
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
    bevelSegments: 3,
    curveSegments: 48,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/**
 * Generates a tapered skeletonized Dauphine watch hand.
 */
function createWatchHandGeometry(
  length: number,
  tail: number,
  width: number,
  thickness: number,
): THREE.ExtrudeGeometry {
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
  return geo;
}

/**
 * Generates a 3D Archimedean spiral Breguet hairspring tube geometry.
 */
function createBreguetHairspringGeometry(
  turns = 4.5,
  minR = 0.06,
  maxR = 0.27,
  tubeR = 0.0075,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = 110;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = minR + (maxR - minR) * t;
    const z = t > 0.88 ? (t - 0.88) * 0.14 : 0; // Breguet terminal overcoil lift
    pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 120, tubeR, 6, false);
}

/**
 * Creates a flat 3D metallic spiral Nivaflex mainspring coil seated inside the open-worked barrel.
 */
function createMainspringSpiralGeometry(
  turns = 6.2,
  minR = 0.1,
  maxR = 0.42,
  tubeR = 0.013,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = 140;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = minR + (maxR - minR) * t;
    pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 140, tubeR, 6, false);
}

/**
 * Creates domed sapphire lens geometry (convex profile facing +Z).
 */
function createSapphireDomeGeometry(radius: number, domeHeight: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const segs = 24;
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const r = t * radius;
    const y = Math.cos(t * Math.PI * 0.5) * domeHeight;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 64);
  geo.rotateX(Math.PI / 2);
  return geo;
}

export function TourbillonStage3D({
  config,
  cameraPreset,
  explodeProgress,
  lumeNight,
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
  onDirectCrownWind,
  onDirectPusherTop,
  onDirectPusherBottom,
  onMagnetDistanceChange,
  onHoverTargetChange,
  onCanvasReady,
  onTourbillonAnchorUpdate,
  onGravityTiltChange,
  onFpsTelemetry,
}: TourbillonStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  // Live animation refs to avoid tearing down WebGL on prop updates
  const livePropsRef = useRef({
    config,
    cameraPreset,
    explodeProgress,
    lumeNight,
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
    onDirectCrownWind,
    onDirectPusherTop,
    onDirectPusherBottom,
    onMagnetDistanceChange,
    onHoverTargetChange,
    onCanvasReady,
    onTourbillonAnchorUpdate,
    onGravityTiltChange,
    onFpsTelemetry,
  });
  livePropsRef.current = {
    config,
    cameraPreset,
    explodeProgress,
    lumeNight,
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
    onDirectCrownWind,
    onDirectPusherTop,
    onDirectPusherBottom,
    onMagnetDistanceChange,
    onHoverTargetChange,
    onCanvasReady,
    onTourbillonAnchorUpdate,
    onGravityTiltChange,
    onFpsTelemetry,
  };

  const reducedMotionRef = useRef(false);
  useEffect(() => {
    return subscribeReducedMotion((reduced) => {
      reducedMotionRef.current = reduced;
    });
  }, []);

  // Tactile mechanical pulse animation states
  const pulseStateRef = useRef({
    windVelocity: 0,
    windingBoostRad: 0,
    topPusherDepress: 0,
    bottomPusherDepress: 0,
    columnWheelStep: 0,
  });

  // Trigger physical winding impulse when user clicks Wind Crown
  useEffect(() => {
    if (windPulseCount > 0) {
      pulseStateRef.current.windVelocity = 11.5;
    }
  }, [windPulseCount]);

  // Trigger upper chronograph pusher depression + column-wheel rotation
  useEffect(() => {
    if (pusherTopPulseCount > 0) {
      pulseStateRef.current.topPusherDepress = 1.0;
      pulseStateRef.current.columnWheelStep += Math.PI / 4;
    }
  }, [pusherTopPulseCount]);

  // Trigger lower chronograph pusher depression
  useEffect(() => {
    if (pusherBottomPulseCount > 0) {
      pulseStateRef.current.bottomPusherDepress = 1.0;
    }
  }, [pusherBottomPulseCount]);

  // Dynamic material & scene update hooks stored in ref
  const sceneUpdaterRef = useRef<{
    applyAppearance: (cfg: WatchConfiguration, isLume: boolean, currentTheme: ThemeMode) => void;
    setCameraGoal: (preset: CameraPresetId, isMagnetLab?: boolean) => void;
  } | null>(null);

  useEffect(() => {
    sceneUpdaterRef.current?.applyAppearance(config, lumeNight, theme);
  }, [config, lumeNight, theme]);

  useEffect(() => {
    sceneUpdaterRef.current?.setCameraGoal(cameraPreset, magnetLabActive);
  }, [cameraPreset, magnetLabActive, resetSignal]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.replaceChildren(renderer.domElement);
    livePropsRef.current.onCanvasReady?.(renderer.domElement);

    const scene = new THREE.Scene();
    const envMap = buildWatchAtelierEnvironment(renderer);
    scene.environment = envMap;

    // 3D Sculpted Neodymium Horseshoe Magnet Assembly (visible in Magnet Lab mode)
    const magnetAssembly = createHorseshoeMagnetAssembly();
    scene.add(magnetAssembly.group);

    const camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || 800) / (container.clientHeight || 600),
      0.1,
      100,
    );
    const initialCam = CAMERA_PRESETS[livePropsRef.current.cameraPreset];
    camera.position.set(...initialCam.pos);
    camera.lookAt(...initialCam.look);

    // Studio Atelier Lighting Rig
    const ambientLight = new THREE.AmbientLight(0xfff5e6, 0.42);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xfff2dc, 2.2);
    keyLight.position.set(4.5, 5.5, 6.5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xcfe4ff, 1.15);
    fillLight.position.set(-5.5, 2.5, 4.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffcf96, 1.45);
    rimLight.position.set(2.5, -4.5, -5.5);
    scene.add(rimLight);

    const tourbillonSpot = new THREE.PointLight(0xffeed8, 1.3, 8);
    tourbillonSpot.position.set(0.4, -1.1, 2.4);
    scene.add(tourbillonSpot);

    const lumeGlowLight = new THREE.PointLight(0x22f5d8, 0, 7);
    lumeGlowLight.position.set(0, 0, 2.2);
    scene.add(lumeGlowLight);

    // Procedural Textures
    const genevaTex = createCotesDeGeneveTexture();
    const forgedCarbonTex = createForgedCarbonTexture();
    const leatherBumpTex = createLeatherGrainTexture();

    // Shared PBR Materials (dynamically updated when user selects Case Metal / Dial / Strap / Lume)
    const caseMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9a17a,
      metalness: 0.95,
      roughness: 0.2,
      clearcoat: 0.45,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.4,
    });

    const bezelMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2ae88,
      metalness: 0.95,
      roughness: 0.18,
      clearcoat: 0.55,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.5,
    });

    const titaniumScrewMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.92,
      roughness: 0.22,
    });

    const bluedScrewMat = new THREE.MeshPhysicalMaterial({
      color: 0x2563eb,
      metalness: 0.88,
      roughness: 0.16,
      clearcoat: 0.7,
    });

    const bridgeMat = new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      map: genevaTex,
      metalness: 0.82,
      roughness: 0.3,
    });

    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x161922,
      metalness: 0.72,
      roughness: 0.42,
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

    const rubyJewelMat = new THREE.MeshPhysicalMaterial({
      color: 0xe11d48,
      emissive: 0xbe123c,
      emissiveIntensity: 0.42,
      metalness: 0.1,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    const dialAccentMat = new THREE.MeshStandardMaterial({
      color: 0xd4a373,
      metalness: 0.92,
      roughness: 0.18,
    });

    const lumeMat = new THREE.MeshStandardMaterial({
      color: 0xe2f9ff,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.12,
      roughness: 0.35,
      metalness: 0.1,
    });

    const chronoHandMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x9f1239,
      emissiveIntensity: 0.25,
      metalness: 0.55,
      roughness: 0.22,
    });

    const sapphireMat = new THREE.MeshPhysicalMaterial({
      color: 0xe8f4ff,
      transparent: true,
      opacity: 0.15,
      roughness: 0.03,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 0.98,
      depthWrite: false,
      envMapIntensity: 1.7,
    });

    const strapMainMat = new THREE.MeshStandardMaterial({
      color: 0x1c1816,
      bumpMap: leatherBumpTex,
      bumpScale: 0.035,
      roughness: 0.72,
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

    // Root Watch Group (allows smooth orbit drag)
    const watchRoot = new THREE.Group();
    scene.add(watchRoot);

    // 7 Exploded Layers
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

    // Subtle exploded alignment wireframe guide rings
    const guideRingGeo = new THREE.RingGeometry(1.76, 1.785, 64);
    const guideRings: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i += 1) {
      const rMesh = new THREE.Mesh(guideRingGeo, guideRingMat);
      watchRoot.add(rMesh);
      guideRings.push(rMesh);
    }

    // ============================================================
    // LAYER 0: CASE MID-BODY, LUGS, FLUTED CROWN, PUSHERS, CASEBACK & STRAPS
    // ============================================================
    const caseBodyGeo = createOctagonalRingGeometry(2.04, 1.56, 0.44, 0.06);
    const caseBodyMesh = new THREE.Mesh(caseBodyGeo, caseMetalMat);
    caseBodyMesh.position.z = -0.05;
    layer0Case.add(caseBodyMesh);

    // Inner dark case wall liner
    const caseLiner = new THREE.Mesh(
      new THREE.CylinderGeometry(1.57, 1.57, 0.48, 48, 1, true),
      plateMat,
    );
    caseLiner.rotation.x = Math.PI / 2;
    caseLiner.position.z = -0.04;
    layer0Case.add(caseLiner);

    // 4 Sculpted Integrated Lugs
    const lugShape = new THREE.Shape();
    lugShape.moveTo(-0.24, 0);
    lugShape.lineTo(0.24, 0);
    lugShape.lineTo(0.17, 0.68);
    lugShape.lineTo(-0.17, 0.68);
    lugShape.closePath();
    const lugGeo = new THREE.ExtrudeGeometry(lugShape, {
      depth: 0.32,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    lugGeo.translate(0, 0, -0.16);

    const lugPositions: Array<[number, number, number]> = [
      [-1.12, 1.72, 0.08],
      [1.12, 1.72, -0.08],
      [-1.12, -1.72, Math.PI - 0.08],
      [1.12, -1.72, Math.PI + 0.08],
    ];
    lugPositions.forEach(([lx, ly, rotZ]) => {
      const lug = new THREE.Mesh(lugGeo, caseMetalMat);
      lug.position.set(lx, ly, -0.12);
      lug.rotation.z = rotZ;
      lug.rotation.x = ly > 0 ? 0.18 : -0.18;
      layer0Case.add(lug);
    });

    // Fluted Winding Crown at 3 o'clock (+X)
    const crownGroup = new THREE.Group();
    crownGroup.position.set(2.12, 0, -0.02);
    layer0Case.add(crownGroup);

    const crownTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.24, 24),
      titaniumScrewMat,
    );
    crownTube.rotation.z = Math.PI / 2;
    crownGroup.add(crownTube);

    const crownBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.29, 0.27, 0.24, 24),
      caseMetalMat,
    );
    crownBody.rotation.z = Math.PI / 2;
    crownBody.position.x = 0.14;
    crownGroup.add(crownBody);

    // 18 radial crown flutes
    const fluteGeo = new THREE.BoxGeometry(0.22, 0.035, 0.045);
    for (let i = 0; i < 18; i += 1) {
      const a = (i * Math.PI * 2) / 18;
      const flute = new THREE.Mesh(fluteGeo, bezelMetalMat);
      flute.position.set(0.14, Math.cos(a) * 0.285, Math.sin(a) * 0.285);
      flute.rotation.x = a;
      crownGroup.add(flute);
    }

    const crownRubyCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.04, 20),
      rubyJewelMat,
    );
    crownRubyCap.rotation.z = Math.PI / 2;
    crownRubyCap.position.x = 0.27;
    crownGroup.add(crownRubyCap);

    // Subtle pulsing champagne-gold raycast halo + hit sphere on 3H Fluted Crown
    const crownHaloMat = new THREE.MeshBasicMaterial({
      color: 0xe8c97e,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const crownHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.016, 10, 36),
      crownHaloMat,
    );
    crownHalo.rotation.y = Math.PI / 2;
    crownHalo.position.x = 0.16;
    crownGroup.add(crownHalo);

    const crownHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 14, 14),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    crownHitMesh.position.x = 0.16;
    crownHitMesh.userData.interactiveId = 'crown';
    crownGroup.add(crownHitMesh);

    // Crown Guards
    const guardGeo = new THREE.BoxGeometry(0.28, 0.18, 0.26);
    const topGuard = new THREE.Mesh(guardGeo, caseMetalMat);
    topGuard.position.set(1.98, 0.34, -0.02);
    topGuard.rotation.z = -0.22;
    const botGuard = new THREE.Mesh(guardGeo, caseMetalMat);
    botGuard.position.set(1.98, -0.34, -0.02);
    botGuard.rotation.z = 0.22;
    layer0Case.add(topGuard, botGuard);

    // Twin Chronograph Pushers (2 o'clock & 4 o'clock) with raycast gold halos
    const pusherHitMeshes: THREE.Mesh[] = [];
    const pusherHaloMats: Record<'pusher-top' | 'pusher-bottom', THREE.MeshBasicMaterial> = {
      'pusher-top': new THREE.MeshBasicMaterial({
        color: 0xe8c97e,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      'pusher-bottom': new THREE.MeshBasicMaterial({
        color: 0xe8c97e,
        transparent: true,
        opacity: 0.38,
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
        new THREE.CylinderGeometry(0.11, 0.125, 0.18, 18),
        titaniumScrewMat,
      );
      collar.rotation.z = Math.PI / 2;
      collar.position.set(1.96, 0, -0.02);
      holder.add(collar);

      const piston = new THREE.Group();
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.145, 0.13, 0.16, 20),
        caseMetalMat,
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.set(2.14, 0, -0.02);
      piston.add(cap);

      const accentBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.149, 0.149, 0.032, 20),
        angleRad > 0 ? rubyJewelMat : bluedScrewMat,
      );
      accentBand.rotation.z = Math.PI / 2;
      accentBand.position.set(2.12, 0, -0.02);
      piston.add(accentBand);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.215, 0.014, 10, 32),
        pusherHaloMats[interactiveId],
      );
      halo.rotation.y = Math.PI / 2;
      halo.position.set(2.17, 0, -0.02);
      piston.add(halo);

      const hitSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 12, 12),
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
    const topPusherPiston = createPusher(0.5, 'pusher-top'); // 2 o'clock (Start / Stop)
    const bottomPusherPiston = createPusher(-0.5, 'pusher-bottom'); // 4 o'clock (Flyback Reset)

    // Exhibition Caseback (with dynamic CanvasTexture showing Engraving + Serial!)
    let casebackTexture: THREE.CanvasTexture | null = null;
    const casebackMat = new THREE.MeshStandardMaterial({
      transparent: true,
      alphaTest: 0.08,
      metalness: 0.78,
      roughness: 0.28,
      side: THREE.DoubleSide,
    });
    const casebackRingMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1.94, 64),
      casebackMat,
    );
    casebackRingMesh.position.z = -0.31;
    casebackRingMesh.rotation.y = Math.PI; // Faces -Z (correctly readable in Exhibition Back camera!)
    layer0Case.add(casebackRingMesh);

    // Exhibition rear sapphire window
    const rearCrystal = new THREE.Mesh(
      new THREE.CircleGeometry(1.26, 48),
      sapphireMat,
    );
    rearCrystal.position.z = -0.3;
    rearCrystal.rotation.y = Math.PI;
    layer0Case.add(rearCrystal);

    // Articulated Curved Strap / Bracelet Assembly (Top + Bottom)
    const strapGroup = new THREE.Group();
    layer0Case.add(strapGroup);

    const strapSegmentRefs: THREE.Mesh[] = [];
    const strapStitchRefs: THREE.Mesh[] = [];
    const braceletMidLinkRefs: THREE.Mesh[] = [];

    const buildCurvedStrapHalf = (dirY: 1 | -1) => {
      const links = 8;
      for (let i = 0; i < links; i += 1) {
        const t = i / (links - 1);
        const segW = 1.88 - t * 0.34;
        const segH = 0.34;
        const segD = 0.14 - t * 0.025;

        // Graceful wrist wrap curve receding along -Z
        const angle = t * 1.05;
        const yPos = dirY * (1.96 + Math.sin(angle) * 2.25);
        const zPos = -0.18 - (1 - Math.cos(angle)) * 2.15;

        const linkGroup = new THREE.Group();
        linkGroup.position.set(0, yPos, zPos);
        linkGroup.rotation.x = dirY * angle;

        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(segW, segH, segD),
          strapMainMat,
        );
        linkGroup.add(pad);
        strapSegmentRefs.push(pad);

        // Side contrast stitching / racing ribs
        const stitchL = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, segH * 0.72, segD + 0.015),
          strapStitchMat,
        );
        stitchL.position.x = -segW * 0.42;
        const stitchR = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, segH * 0.72, segD + 0.015),
          strapStitchMat,
        );
        stitchR.position.x = segW * 0.42;
        linkGroup.add(stitchL, stitchR);
        strapStitchRefs.push(stitchL, stitchR);

        // Center polished H-link inlay (shown prominently for Brushed Titanium Bracelet)
        const midLink = new THREE.Mesh(
          new THREE.BoxGeometry(segW * 0.42, segH * 0.85, segD + 0.02),
          bezelMetalMat,
        );
        linkGroup.add(midLink);
        braceletMidLinkRefs.push(midLink);

        strapGroup.add(linkGroup);
      }
    };
    buildCurvedStrapHalf(1);
    buildCurvedStrapHalf(-1);

    // ============================================================
    // LAYER 1: MAINPLATE, CÔTES DE GENÈVE BRIDGES & MESHED GEAR TRAIN
    // ============================================================
    // Openworked perimeter mainplate ring (keeps 6 o'clock tourbillon 100% open!)
    const mainplateShape = new THREE.Shape();
    mainplateShape.absarc(0, 0, 1.54, 0, Math.PI * 2, false);

    // Large circular tourbillon aperture at 6 o'clock
    const tourbHole = new THREE.Path();
    tourbHole.absarc(0, -0.78, 0.56, 0, Math.PI * 2, true);
    mainplateShape.holes.push(tourbHole);

    // Skeleton weight-relief apertures left & right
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
      bevelSegments: 2,
      curveSegments: 40,
    });
    mainplateGeo.translate(0, 0, -0.15);
    const mainplateMesh = new THREE.Mesh(mainplateGeo, plateMat);
    layer1GearTrain.add(mainplateMesh);

    // Sculpted Côtes de Genève Upper Barrel Bridge (upper half arc)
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
    const upperBridgeMesh = new THREE.Mesh(upperBridgeGeo, bridgeMat);
    layer1GearTrain.add(upperBridgeMesh);

    // Lower V-Bridge supporting the gear train flanking the tourbillon
    const flankBridgeGeo = new THREE.BoxGeometry(0.28, 0.86, 0.055);
    const leftFlankBridge = new THREE.Mesh(flankBridgeGeo, bridgeMat);
    leftFlankBridge.position.set(-0.98, -0.45, -0.01);
    leftFlankBridge.rotation.z = 0.42;
    const rightFlankBridge = new THREE.Mesh(flankBridgeGeo, bridgeMat);
    rightFlankBridge.position.set(0.98, -0.45, -0.01);
    rightFlankBridge.rotation.z = -0.42;
    layer1GearTrain.add(leftFlankBridge, rightFlankBridge);

    // Meshed Animated Gears!
    // 1. Mainspring Barrel (12 o'clock) — Open-Worked Barrel revealing Coiling 3D Nivaflex Mainspring!
    const barrelMesh = new THREE.Mesh(
      createGearGeometry(34, 0.56, 0.49, 0.16, 0.07, 6),
      rhodiumGearMat,
    );
    barrelMesh.position.set(0, 0.72, -0.06);
    layer1GearTrain.add(barrelMesh);

    // Recessed dark barrel housing behind the visible coiling spring
    const barrelDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.44, 0.032, 32),
      plateMat,
    );
    barrelDrum.rotation.x = Math.PI / 2;
    barrelDrum.position.set(0, 0.72, -0.105);
    layer1GearTrain.add(barrelDrum);

    // Visible Coiling 3D Nivaflex Mainspring Spiral (tightens visibly as power reserve climbs 0->72h!)
    const mainspringCoilMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8b263,
      emissive: 0x3b2a0c,
      emissiveIntensity: 0.18,
      metalness: 0.94,
      roughness: 0.18,
      clearcoat: 0.65,
    });
    const mainspringCoilMesh = new THREE.Mesh(
      createMainspringSpiralGeometry(6.2, 0.095, 0.41, 0.0135),
      mainspringCoilMat,
    );
    mainspringCoilMesh.position.set(0, 0.72, -0.082);
    layer1GearTrain.add(mainspringCoilMesh);

    // 2. Center Wheel (0, 0)
    const centerWheelMesh = new THREE.Mesh(
      createGearGeometry(30, 0.48, 0.41, 0.14, 0.055, 5),
      brassGearMat,
    );
    centerWheelMesh.position.set(0, 0, -0.085);
    layer1GearTrain.add(centerWheelMesh);

    // 3. Third Wheel (2:30 o'clock)
    const thirdWheelMesh = new THREE.Mesh(
      createGearGeometry(24, 0.39, 0.33, 0.11, 0.055, 5),
      brassGearMat,
    );
    thirdWheelMesh.position.set(0.68, 0.18, -0.05);
    layer1GearTrain.add(thirdWheelMesh);

    // 4. Fourth Wheel (8:30 o'clock)
    const fourthWheelMesh = new THREE.Mesh(
      createGearGeometry(26, 0.41, 0.35, 0.12, 0.055, 5),
      rhodiumGearMat,
    );
    fourthWheelMesh.position.set(-0.68, 0.14, -0.045);
    layer1GearTrain.add(fourthWheelMesh);

    // 5. Chronograph Column Wheel (4 o'clock, iconic blued steel 8-pillar ratchet!)
    const columnWheelGroup = new THREE.Group();
    columnWheelGroup.position.set(0.84, -0.48, 0.01);
    const cwBase = new THREE.Mesh(
      createGearGeometry(16, 0.21, 0.16, 0.06, 0.035, 0),
      bluedScrewMat,
    );
    columnWheelGroup.add(cwBase);
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI * 2) / 8;
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.08, 10),
        bluedScrewMat,
      );
      pillar.rotation.x = Math.PI / 2;
      pillar.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.035);
      columnWheelGroup.add(pillar);
    }
    layer1GearTrain.add(columnWheelGroup);

    // Ruby Jewel Bearings seated in 18K Gold Chatons across the movement bridges
    const addRubyChaton = (parent: THREE.Object3D, x: number, y: number, z: number, r = 0.065) => {
      const chaton = new THREE.Mesh(
        new THREE.TorusGeometry(r * 1.18, r * 0.28, 12, 24),
        brassGearMat,
      );
      chaton.position.set(x, y, z);
      const ruby = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r * 0.85, 0.045, 20),
        rubyJewelMat,
      );
      ruby.rotation.x = Math.PI / 2;
      ruby.position.set(x, y, z + 0.006);
      parent.add(chaton, ruby);
    };

    addRubyChaton(layer1GearTrain, 0, 0.72, 0.035, 0.072);
    addRubyChaton(layer1GearTrain, 0.68, 0.18, 0.025, 0.062);
    addRubyChaton(layer1GearTrain, -0.68, 0.14, 0.025, 0.062);
    addRubyChaton(layer1GearTrain, -0.96, -0.45, 0.03, 0.052);
    addRubyChaton(layer1GearTrain, 0.96, -0.45, 0.03, 0.052);
    addRubyChaton(layer1GearTrain, -0.52, 0.78, 0.035, 0.048);
    addRubyChaton(layer1GearTrain, 0.52, 0.78, 0.035, 0.048);

    // Heat-blued bridge screws (material switches between blued & titanium per dial finish)
    const bridgeScrews: THREE.Mesh[] = [];
    const screwCoords: Array<[number, number, number]> = [
      [-1.08, 0.42, 0.04],
      [1.08, 0.42, 0.04],
      [-0.78, 0.94, 0.04],
      [0.78, 0.94, 0.04],
      [-1.12, -0.68, 0.035],
      [1.12, -0.68, 0.035],
    ];
    const microScrewGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.03, 16);
    screwCoords.forEach(([sx, sy, sz]) => {
      const sMesh = new THREE.Mesh(microScrewGeo, bluedScrewMat);
      sMesh.rotation.x = Math.PI / 2;
      sMesh.position.set(sx, sy, sz);
      layer1GearTrain.add(sMesh);
      bridgeScrews.push(sMesh);
    });

    // ============================================================
    // LAYER 2: 60-SECOND FLYING TOURBILLON CAGE AT 6 O'CLOCK!
    // ============================================================
    const tourbillonAnchor = new THREE.Group();
    tourbillonAnchor.position.set(0, -0.78, 0.04);
    layer2Tourbillon.add(tourbillonAnchor);

    // Polished metallic aperture bezel ring framing the tourbillon cutout
    const tourbFrameRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.042, 16, 48),
      dialAccentMat,
    );
    tourbillonAnchor.add(tourbFrameRing);

    // Rotating 60-second Flying Tourbillon Cage
    const tourbillonCageGroup = new THREE.Group();
    tourbillonAnchor.add(tourbillonCageGroup);

    // Upper & lower 3-arm lyre carriage rims
    const cageRimGeo = new THREE.TorusGeometry(0.46, 0.026, 12, 42);
    const upperCageRim = new THREE.Mesh(cageRimGeo, rhodiumGearMat);
    upperCageRim.position.z = 0.075;
    const lowerCageRim = new THREE.Mesh(cageRimGeo, rhodiumGearMat);
    lowerCageRim.position.z = -0.075;
    tourbillonCageGroup.add(upperCageRim, lowerCageRim);

    // 3 sculpted radial tourbillon bridge arms + 3 connecting titanium pillars + luminous tip marker
    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI * 2) / 3;
      const armTop = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.044, 0.022),
        rhodiumGearMat,
      );
      armTop.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.082);
      armTop.rotation.z = a;
      tourbillonCageGroup.add(armTop);

      const armBot = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.044, 0.022),
        brassGearMat,
      );
      armBot.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, -0.082);
      armBot.rotation.z = a;
      tourbillonCageGroup.add(armBot);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.16, 12),
        brassGearMat,
      );
      pillar.rotation.x = Math.PI / 2;
      pillar.position.set(Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0);
      tourbillonCageGroup.add(pillar);
    }

    // Small seconds pointer arrow on arm 0 (blued steel with lume tip)
    const cagePointer = new THREE.Mesh(
      new THREE.ConeGeometry(0.045, 0.14, 4),
      bluedScrewMat,
    );
    cagePointer.position.set(0, 0.49, 0.095);
    tourbillonCageGroup.add(cagePointer);

    const cageLumeDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 12, 12),
      lumeMat,
    );
    cageLumeDot.position.set(0, 0.51, 0.105);
    tourbillonCageGroup.add(cageLumeDot);

    // Oscillating 4Hz / 5Hz Balance Wheel inside the Tourbillon Cage!
    const balanceWheelGroup = new THREE.Group();
    balanceWheelGroup.position.z = 0.015;
    tourbillonCageGroup.add(balanceWheelGroup);

    const balanceRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.028, 12, 42),
      brassGearMat,
    );
    balanceWheelGroup.add(balanceRim);

    const balanceCrossbar = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.035, 0.02),
      brassGearMat,
    );
    balanceWheelGroup.add(balanceCrossbar);

    // 6 micro inertia timing weights around balance wheel rim
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI * 2) / 6;
      const weight = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.045, 10),
        dialAccentMat,
      );
      weight.position.set(Math.cos(a) * 0.39, Math.sin(a) * 0.39, 0);
      weight.rotation.z = a;
      balanceWheelGroup.add(weight);
    }

    // Hairspring Alloy PBR Materials (Nivarox Blued Steel vs Iridescent Silicon Spiromax Si)
    const nivaroxHairspringMat = new THREE.MeshPhysicalMaterial({
      color: 0x2563eb,
      emissive: 0x000000,
      emissiveIntensity: 0,
      metalness: 0.9,
      roughness: 0.16,
      clearcoat: 0.75,
    });

    const siliconHairspringMat = new THREE.MeshPhysicalMaterial({
      color: 0x6366f1,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.45,
      metalness: 0.72,
      roughness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });

    // Spiral Breguet Hairspring (switches material live between Nivarox Steel & Silicon Spiromax!)
    const hairspringMesh = new THREE.Mesh(
      createBreguetHairspringGeometry(4.5, 0.055, 0.25, 0.0085),
      nivaroxHairspringMat,
    );
    hairspringMesh.position.z = 0.038;
    tourbillonCageGroup.add(hairspringMesh);

    // Subtle Tourbillon Magnetic Field Status Ring (Crimson alarm when magnetized, Emerald shield on Si-14)
    const tourbMagneticAuraMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const tourbMagneticAuraRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.026, 12, 48),
      tourbMagneticAuraMat,
    );
    tourbMagneticAuraRing.position.z = 0.05;
    tourbillonAnchor.add(tourbMagneticAuraRing);

    // 15-Tooth Escape Wheel inside lower cage
    const escapeWheelMesh = new THREE.Mesh(
      createGearGeometry(15, 0.23, 0.16, 0.06, 0.024, 3),
      brassGearMat,
    );
    escapeWheelMesh.position.set(0.14, 0.08, -0.045);
    tourbillonCageGroup.add(escapeWheelMesh);

    // Central Glowing Synthetic Ruby Pivot Jewel in 18K Gold Chaton
    addRubyChaton(tourbillonCageGroup, 0, 0, 0.092, 0.075);

    // ============================================================
    // LAYER 3: OPENWORKED SKELETON DIAL, 12 FACETED INDICES & LUME
    // ============================================================
    // Sloped metallic outer chapter ring / rehaut
    const chapterRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.52, 0.065, 16, 64),
      plateMat,
    );
    chapterRing.position.z = 0.12;
    layer3SkeletonDial.add(chapterRing);

    // 60 crisp minute hash marks around chapter ring
    const tickGeo = new THREE.BoxGeometry(0.016, 0.065, 0.015);
    for (let i = 0; i < 60; i += 1) {
      const a = (i * Math.PI * 2) / 60;
      const isHour = i % 5 === 0;
      const tick = new THREE.Mesh(
        tickGeo,
        isHour ? dialAccentMat : titaniumScrewMat,
      );
      tick.scale.set(isHour ? 1.5 : 0.85, isHour ? 1.35 : 0.8, 1);
      tick.position.set(Math.sin(a) * 1.46, Math.cos(a) * 1.46, 0.145);
      tick.rotation.z = -a;
      layer3SkeletonDial.add(tick);
    }

    // 12 Faceted Applied Baton Indices with Super-LumiNova Inlays!
    for (let h = 0; h < 12; h += 1) {
      const a = (h * Math.PI * 2) / 12;
      if (h === 6) {
        // Short framing marker beneath 6 o'clock tourbillon
        const shortIdx = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.11, 0.04),
          dialAccentMat,
        );
        shortIdx.position.set(0, -1.43, 0.155);
        const shortLume = new THREE.Mesh(
          new THREE.BoxGeometry(0.04, 0.07, 0.018),
          lumeMat,
        );
        shortLume.position.set(0, -1.43, 0.175);
        layer3SkeletonDial.add(shortIdx, shortLume);
        continue;
      }

      const isTwelve = h === 0;
      const offsets = isTwelve ? [-0.062, 0.062] : [0];
      offsets.forEach((offX) => {
        const holder = new THREE.Group();
        holder.rotation.z = -a;

        const baton = new THREE.Mesh(
          new THREE.BoxGeometry(isTwelve ? 0.075 : 0.09, 0.28, 0.045),
          dialAccentMat,
        );
        baton.position.set(offX, 1.29, 0.155);
        holder.add(baton);

        const lumeStrip = new THREE.Mesh(
          new THREE.BoxGeometry(isTwelve ? 0.036 : 0.044, 0.21, 0.022),
          lumeMat,
        );
        lumeStrip.position.set(offX, 1.29, 0.178);
        holder.add(lumeStrip);

        layer3SkeletonDial.add(holder);
      });
    }

    // Architectural Skeleton Dial Struts (connecting center hub to 12, 3, 9 o'clock)
    const strutGeo = new THREE.BoxGeometry(0.085, 1.25, 0.03);
    const strutLeft = new THREE.Mesh(strutGeo, bridgeMat);
    strutLeft.position.set(-0.68, 0, 0.105);
    strutLeft.rotation.z = Math.PI / 2;
    const strutRight = new THREE.Mesh(strutGeo, bridgeMat);
    strutRight.position.set(0.68, 0, 0.105);
    strutRight.rotation.z = Math.PI / 2;
    layer3SkeletonDial.add(strutLeft, strutRight);

    // 9 o'clock Power Reserve Subdial Ring
    const prRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.024, 12, 36),
      dialAccentMat,
    );
    prRing.position.set(-0.84, 0.04, 0.13);
    layer3SkeletonDial.add(prRing);

    // Ruby low-reserve warning arc on 9 o'clock subdial
    const prLowArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.018, 8, 16, Math.PI * 0.45),
      rubyJewelMat,
    );
    prLowArc.position.set(-0.84, 0.04, 0.138);
    prLowArc.rotation.z = -Math.PI * 0.85;
    layer3SkeletonDial.add(prLowArc);

    // 3 o'clock Chronograph 30-Minute Register Ring
    const chronoSubRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.024, 12, 36),
      dialAccentMat,
    );
    chronoSubRing.position.set(0.84, 0.04, 0.13);
    layer3SkeletonDial.add(chronoSubRing);

    // Perpetual Calendar Moonphase Disc (visible when Perpetual calibre is active!)
    const perpetualDiscGroup = new THREE.Group();
    perpetualDiscGroup.position.set(0, 0.68, 0.125);
    const moonBackdrop = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 32),
      bluedScrewMat,
    );
    const moonGold = new THREE.Mesh(
      new THREE.CircleGeometry(0.09, 24),
      brassGearMat,
    );
    moonGold.position.set(0.07, 0.05, 0.008);
    const moonRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.285, 0.02, 10, 32),
      dialAccentMat,
    );
    perpetualDiscGroup.add(moonBackdrop, moonGold, moonRing);
    layer3SkeletonDial.add(perpetualDiscGroup);

    // ============================================================
    // LAYER 4: FACETED DAUPHINE HANDS & CHRONOGRAPH SWEEP HANDS
    // ============================================================
    // Hour Hand
    const hourHandPivot = new THREE.Group();
    hourHandPivot.position.z = 0.21;
    const hourBlade = new THREE.Mesh(
      createWatchHandGeometry(0.86, 0.18, 0.095, 0.026),
      dialAccentMat,
    );
    const hourLume = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.56, 0.016),
      lumeMat,
    );
    hourLume.position.set(0, 0.44, 0.018);
    hourHandPivot.add(hourBlade, hourLume);
    layer4Hands.add(hourHandPivot);

    // Minute Hand
    const minuteHandPivot = new THREE.Group();
    minuteHandPivot.position.z = 0.255;
    const minuteBlade = new THREE.Mesh(
      createWatchHandGeometry(1.26, 0.22, 0.078, 0.024),
      dialAccentMat,
    );
    const minuteLume = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.88, 0.016),
      lumeMat,
    );
    minuteLume.position.set(0, 0.64, 0.018);
    minuteHandPivot.add(minuteBlade, minuteLume);
    layer4Hands.add(minuteHandPivot);

    // Central Chronograph Sweep Seconds Hand (slim needle + ruby arrow tip!)
    const chronoSecondsPivot = new THREE.Group();
    chronoSecondsPivot.position.z = 0.295;
    const chronoShaft = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 1.62, 0.016),
      chronoHandMat,
    );
    chronoShaft.position.y = 0.52;
    const chronoTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.052, 0.15, 4),
      chronoHandMat,
    );
    chronoTip.position.y = 1.35;
    const chronoTailRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.018, 10, 20),
      chronoHandMat,
    );
    chronoTailRing.position.y = -0.34;
    chronoSecondsPivot.add(chronoShaft, chronoTip, chronoTailRing);
    layer4Hands.add(chronoSecondsPivot);

    // Split-Seconds Rattrapante Secondary Hand (blued steel, visible on Rattrapante calibre)
    const rattrapanteHandPivot = new THREE.Group();
    rattrapanteHandPivot.position.z = 0.28;
    const rattShaft = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 1.54, 0.014),
      bluedScrewMat,
    );
    rattShaft.position.y = 0.48;
    rattrapanteHandPivot.add(rattShaft);
    layer4Hands.add(rattrapanteHandPivot);

    // 9 o'clock Power Reserve Subdial Needle
    const powerReserveNeedlePivot = new THREE.Group();
    powerReserveNeedlePivot.position.set(-0.84, 0.04, 0.175);
    const prNeedle = new THREE.Mesh(
      createWatchHandGeometry(0.24, 0.06, 0.028, 0.015),
      chronoHandMat,
    );
    powerReserveNeedlePivot.add(prNeedle);
    layer4Hands.add(powerReserveNeedlePivot);

    // 3 o'clock Chronograph 30-Minute Subdial Needle
    const chronoMinutesPivot = new THREE.Group();
    chronoMinutesPivot.position.set(0.84, 0.04, 0.175);
    const cmNeedle = new THREE.Mesh(
      createWatchHandGeometry(0.24, 0.06, 0.028, 0.015),
      dialAccentMat,
    );
    chronoMinutesPivot.add(cmNeedle);
    layer4Hands.add(chronoMinutesPivot);

    // Central Cannon Pinion Cap
    const centerCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.11, 0.11, 24),
      dialAccentMat,
    );
    centerCap.rotation.x = Math.PI / 2;
    centerCap.position.z = 0.27;
    layer4Hands.add(centerCap);

    // ============================================================
    // LAYER 5: SCULPTED OCTAGONAL BEZEL + 8 MACHINED TITANIUM SCREWS
    // ============================================================
    const bezelGeo = createOctagonalRingGeometry(1.98, 1.54, 0.18, 0.045);
    const bezelMesh = new THREE.Mesh(bezelGeo, bezelMetalMat);
    bezelMesh.position.z = 0.24;
    layer5Bezel.add(bezelMesh);

    // 8 Machined Countersunk Titanium Bezel Screws with aligned radial slots!
    const bezelScrewGeo = new THREE.CylinderGeometry(0.092, 0.092, 0.04, 20);
    const bezelSlotGeo = new THREE.BoxGeometry(0.145, 0.024, 0.048);
    const slotDarkMat = new THREE.MeshBasicMaterial({ color: 0x101319 });

    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI * 2) / 8 + Math.PI / 8;
      const sx = Math.cos(a) * 1.75;
      const sy = Math.sin(a) * 1.75 * 1.032;

      const screwGroup = new THREE.Group();
      screwGroup.position.set(sx, sy, 0.355);
      screwGroup.rotation.z = a;

      const head = new THREE.Mesh(bezelScrewGeo, titaniumScrewMat);
      head.rotation.x = Math.PI / 2;
      const slot = new THREE.Mesh(bezelSlotGeo, slotDarkMat);
      slot.position.z = 0.006;

      screwGroup.add(head, slot);
      layer5Bezel.add(screwGroup);
    }

    // ============================================================
    // LAYER 6: DOMED SAPPHIRE CRYSTAL
    // ============================================================
    const sapphireDome = new THREE.Mesh(
      createSapphireDomeGeometry(1.62, 0.22),
      sapphireMat,
    );
    sapphireDome.position.z = 0.34;
    layer6Sapphire.add(sapphireDome);

    // Subtle anti-reflective sapphire perimeter gasket gleam
    const sapphireRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.57, 0.018, 10, 64),
      new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.28,
      }),
    );
    sapphireRim.position.z = 0.35;
    layer6Sapphire.add(sapphireRim);

    // ============================================================
    // DYNAMIC APPEARANCE SYNCHRONIZATION (METAL, DIAL, STRAP, ENGRAVING, LUME)
    // ============================================================
    const applyAppearance = (
      cfg: WatchConfiguration,
      isLume: boolean,
      currentTheme: ThemeMode,
    ) => {
      const calibre = getCalibreById(cfg.calibreId);
      const metal = getCaseMetalById(cfg.caseMetalId);
      const dial = getDialFinishById(cfg.dialFinishId);
      const strap = getStrapById(cfg.strapId);

      // Update Case & Bezel Metal PBR
      caseMetalMat.color.set(metal.hex);
      caseMetalMat.metalness = metal.metalness;
      caseMetalMat.roughness = metal.roughness;
      caseMetalMat.clearcoat = metal.clearcoat;
      caseMetalMat.map = metal.isForgedCarbon ? forgedCarbonTex : null;
      caseMetalMat.needsUpdate = true;

      bezelMetalMat.color.set(metal.bezelHex);
      bezelMetalMat.metalness = metal.metalness;
      bezelMetalMat.roughness = Math.max(0.12, metal.roughness - 0.03);
      bezelMetalMat.clearcoat = metal.clearcoat + 0.1;
      bezelMetalMat.map = metal.isForgedCarbon ? forgedCarbonTex : null;
      bezelMetalMat.needsUpdate = true;

      // Update Skeleton Dial Finishes
      bridgeMat.color.set(dial.bridgeHex);
      plateMat.color.set(dial.plateHex);
      dialAccentMat.color.set(dial.accentHex);

      bridgeScrews.forEach((s) => {
        s.material = dial.bluedScrews ? bluedScrewMat : titaniumScrewMat;
      });

      // Complication visibility (Perpetual Moonphase vs Rattrapante Split Hand)
      perpetualDiscGroup.visible = calibre.hasPerpetualCalendar;
      rattrapanteHandPivot.visible = calibre.hasSplitChronograph;

      // Update Strap / Bracelet appearance
      const isBracelet = strap.style === 'bracelet';
      strapMainMat.color.set(isBracelet ? metal.hex : strap.hex);
      strapMainMat.metalness = isBracelet ? 0.92 : strap.style === 'rubber' ? 0.12 : 0.06;
      strapMainMat.roughness = isBracelet ? 0.25 : strap.style === 'alcantara' ? 0.92 : strap.style === 'rubber' ? 0.58 : 0.72;
      strapMainMat.bumpMap = strap.style === 'alligator' ? leatherBumpTex : null;
      strapMainMat.needsUpdate = true;

      strapStitchMat.color.set(strap.stitchHex);
      strapStitchRefs.forEach((m) => {
        m.visible = !isBracelet;
      });
      braceletMidLinkRefs.forEach((m) => {
        m.visible = isBracelet;
      });

      // Rebuild Live Laser-Engraved Exhibition Caseback CanvasTexture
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

      // Lume Night vs Studio Atelier Lighting
      if (isLume) {
        lumeMat.emissive.set(0x00f5d4);
        lumeMat.emissiveIntensity = 3.4;
        lumeMat.color.set(0x7ef9ff);
        rubyJewelMat.emissiveIntensity = 1.9;
        ambientLight.intensity = 0.08;
        keyLight.intensity = 0.28;
        fillLight.intensity = 0.22;
        rimLight.intensity = 0.85;
        tourbillonSpot.intensity = 0.45;
        lumeGlowLight.intensity = 2.6;
        lumeGlowLight.color.set(dial.lumeHex);
        renderer.toneMappingExposure = 1.08;
      } else {
        lumeMat.emissive.set(dial.lumeHex);
        lumeMat.emissiveIntensity = 0.14;
        lumeMat.color.set(0xf3f8fc);
        rubyJewelMat.emissiveIntensity = 0.45;
        ambientLight.intensity = currentTheme === 'light' ? 0.54 : 0.46;
        keyLight.intensity = currentTheme === 'light' ? 2.4 : 2.25;
        fillLight.intensity = 1.25;
        rimLight.intensity = 1.55;
        tourbillonSpot.intensity = 1.4;
        lumeGlowLight.intensity = 0;
        renderer.toneMappingExposure = currentTheme === 'light' ? 1.24 : 1.18;
      }
    };

    // Camera Smooth Orbit + Preset Transition State
    const camGoal: CameraTargetState = {
      pos: new THREE.Vector3(...initialCam.pos),
      look: new THREE.Vector3(...initialCam.look),
    };
    const camCurrentLook = new THREE.Vector3(...initialCam.look);

    const setCameraGoal = (preset: CameraPresetId, isMagnetLab = false) => {
      const target = isMagnetLab ? MAGNET_LAB_CAMERA : CAMERA_PRESETS[preset];
      camGoal.pos.set(...target.pos);
      camGoal.look.set(...target.look);
    };

    sceneUpdaterRef.current = { applyAppearance, setCameraGoal };
    applyAppearance(
      livePropsRef.current.config,
      livePropsRef.current.lumeNight,
      livePropsRef.current.theme,
    );
    if (livePropsRef.current.magnetLabActive) {
      setCameraGoal(livePropsRef.current.cameraPreset, true);
    }

    // Direct 3D Raycast + 360° Orbit Pointer Controller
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
      const id = hits[0].object.userData.interactiveId as InteractiveTargetId | undefined;
      return id ?? null;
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
      if (hit === 'magnet') {
        dragMode = 'magnet';
      } else if (hit === 'crown') {
        dragMode = 'crown';
      } else if (hit === 'pusher-top') {
        dragMode = 'pusher-top';
      } else if (hit === 'pusher-bottom') {
        dragMode = 'pusher-bottom';
      } else {
        dragMode = 'orbit';
      }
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
        orbitTargetPitch = Math.max(-1.1, Math.min(1.1, orbitTargetPitch + dy * 0.0075));
      } else if (dragMode === 'crown') {
        // Dragging vertically directly winds the 3D fluted crown!
        crownGroup.rotation.x -= dy * 0.065;
        crownDragAccumPx += Math.abs(dy);
        if (crownDragAccumPx >= 18) {
          const turns = Math.floor(crownDragAccumPx / 18);
          crownDragAccumPx -= turns * 18;
          crownWoundDuringDrag = true;
          livePropsRef.current.onDirectCrownWind?.(turns);
        }
      } else if (dragMode === 'magnet') {
        // Dragging right brings magnet closer (0.5 cm), dragging left pulls away (15.0 cm)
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

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    // Reset manual orbit subtly when switching camera presets
    const origSetCamGoal = setCameraGoal;
    sceneUpdaterRef.current.setCameraGoal = (preset, isMagnetLab = false) => {
      orbitTargetYaw = 0;
      orbitTargetPitch = 0;
      origSetCamGoal(preset, isMagnetLab);
    };

    // IntersectionObserver + visibilitychange GPU Throttle when scrolled off-screen or tab hidden
    let isVisible = true;
    let isDisposed = false;
    let rafId = 0;
    let lastTimestamp = performance.now();
    let oscClockSec = 0;
    let lastPausedReported = false;
    const fpsSampler = createFpsTelemetrySampler(500);
    let scheduleOrPause = () => {};

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
              scheduleOrPause();
            },
            { threshold: 0.05 },
          )
        : null;
    io?.observe(container);

    // ResizeObserver for crisp responsive desktop & mobile aspect ratios
    const handleResize = () => {
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 560;
      const aspect = w / h;
      camera.aspect = aspect;
      camera.fov = aspect < 0.9 ? 44 : 34;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    handleResize();
    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    ro?.observe(container);
    window.addEventListener('resize', handleResize);

    // 60FPS Real Mechanical Simulation Loop
    // Seed initial clock time at iconic haute horlogerie 10:10:35 (shows hands symmetrically framing the 6 o'clock tourbillon!)
    let simTimeSec = 10 * 3600 + 10 * 60 + 35;
    let smoothExplode = livePropsRef.current.explodeProgress;
    let smoothCoilTightness = livePropsRef.current.mainspringCoilTightness;
    let lastReportedTilt = -1;
    let lastAnchorReportMs = 0;
    const tourbWorldPos = new THREE.Vector3();

    const animate = (now: number) => {
      rafId = 0;
      if (isDisposed || !shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) {
        fpsSampler.reset();
        livePropsRef.current.onFpsTelemetry?.({ fps: 0, frameMs: 0, paused: true });
        return;
      }

      const dt = clampFrameDelta(now, lastTimestamp, 0.05);
      lastTimestamp = now;

      const props = livePropsRef.current;
      const pulse = pulseStateRef.current;
      const reducedMotion = reducedMotionRef.current;
      const simDt = props.movementPaused ? 0 : dt;
      oscClockSec += simDt;
      const realOscTime = oscClockSec;

      if (props.movementPaused) {
        if (!lastPausedReported) {
          lastPausedReported = true;
          fpsSampler.reset();
          props.onFpsTelemetry?.({ fps: 0, frameMs: 0, paused: true });
        }
      } else {
        if (lastPausedReported) {
          lastPausedReported = false;
          fpsSampler.reset();
        }
        const sample = fpsSampler.record(now);
        if (sample) {
          props.onFpsTelemetry?.(sample);
        }
      }

      // Advance mechanical clock with Time-Warp (1x / 60x / 3600x)
      if (props.powerReserveHours > 0.1 && simDt > 0) {
        simTimeSec += simDt * props.timeWarp;
      }

      // Crown winding momentum decay & visual rotation
      if (pulse.windVelocity > 0.05) {
        const deltaWind = pulse.windVelocity * dt;
        pulse.windingBoostRad += deltaWind;
        crownGroup.rotation.x += deltaWind * 1.4;
        pulse.windVelocity *= Math.pow(0.08, dt);
      }

      // Chronograph pushers physical spring return
      if (pulse.topPusherDepress > 0.005) {
        pulse.topPusherDepress *= Math.pow(0.015, dt);
      } else {
        pulse.topPusherDepress = 0;
      }
      if (pulse.bottomPusherDepress > 0.005) {
        pulse.bottomPusherDepress *= Math.pow(0.015, dt);
      } else {
        pulse.bottomPusherDepress = 0;
      }
      topPusherPiston.position.x = -pulse.topPusherDepress * 0.11;
      bottomPusherPiston.position.x = -pulse.bottomPusherDepress * 0.11;

      // Smoothly step column wheel
      columnWheelGroup.rotation.z +=
        (pulse.columnWheelStep - columnWheelGroup.rotation.z) * Math.min(1, dt * 12);

      // Compute exact coupled horological kinematics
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

      // Switch Hairspring PBR material live (Nivarox Blued Steel vs Iridescent Silicon Spiromax Si)
      const isSilicon = props.hairspringMaterial === 'silicon-spiromax';
      const targetHairspringMat = isSilicon ? siliconHairspringMat : nivaroxHairspringMat;
      if (hairspringMesh.material !== targetHairspringMat) {
        hairspringMesh.material = targetHairspringMat;
      }

      // Apply rotations to 3D horological assemblies + Magnetic Balance Spasm Physics!
      tourbillonCageGroup.rotation.z = angles.tourbillonCageRad;
      const spasm = props.isMagnetized ? props.magneticSpasmIntensity : 0;
      if (spasm > 0.02 && props.powerReserveHours > 0.1) {
        // Ferromagnetic Nivarox coil-sticking: clipped amplitude + rapid erratic double-beat shudder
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
        nivaroxHairspringMat.emissiveIntensity = 0.25 + 0.55 * spasm * (0.5 + 0.5 * Math.sin(realOscTime * 16));
      } else {
        balanceWheelGroup.rotation.z = oscAngles.balanceWheelRad;
        hairspringMesh.scale.set(
          oscAngles.hairspringScale,
          oscAngles.hairspringScale,
          1,
        );
        hairspringMesh.rotation.z = 0;
        nivaroxHairspringMat.emissiveIntensity = 0;
      }
      escapeWheelMesh.rotation.z = oscAngles.escapeWheelRad;

      // Tourbillon magnetic status aura ring (crimson alarm on magnetized Nivarox; calm emerald shield on Silicon)
      if (props.magnetLabActive && props.isMagnetized) {
        tourbMagneticAuraMat.color.setHex(0xf43f5e);
        tourbMagneticAuraMat.opacity = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(realOscTime * 10));
      } else if (props.magnetLabActive && isSilicon && props.magneticFluxGauss >= 800) {
        tourbMagneticAuraMat.color.setHex(0x10b981);
        tourbMagneticAuraMat.opacity = 0.26 + 0.16 * Math.sin(realOscTime * 4);
      } else {
        tourbMagneticAuraMat.opacity = 0;
      }

      // Open-worked Barrel & Visibly Coiling 3D Nivaflex Mainspring!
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

      // Subtle glowing champagne-gold pulse on interactive 3D Crown & Pusher halos
      const haloPulse = 0.24 + 0.18 * (0.5 + 0.5 * Math.sin(realOscTime * 2.8));
      crownHaloMat.opacity = hoveredTarget === 'crown' || dragMode === 'crown' ? 0.92 : haloPulse + 0.08;
      pusherHaloMats['pusher-top'].opacity =
        hoveredTarget === 'pusher-top' || pulse.topPusherDepress > 0.05 ? 0.92 : haloPulse;
      pusherHaloMats['pusher-bottom'].opacity =
        hoveredTarget === 'pusher-bottom' || pulse.bottomPusherDepress > 0.05 ? 0.92 : haloPulse;

      // Update 3D Sculpted Horseshoe Neodymium Magnet & Animated Cyan Flux Lines
      magnetAssembly.updateVisuals({
        active: props.magnetLabActive,
        distanceCm: props.magnetDistanceCm,
        fluxGauss: props.magneticFluxGauss,
        isMagnetized: props.isMagnetized,
        timeSec: realOscTime,
        dt,
        hovered: hoveredTarget === 'magnet' || dragMode === 'magnet',
      });

      // Smooth 7-Layer Exploded Calibre Separation
      smoothExplode += (props.explodeProgress - smoothExplode) * frameDamping(7.5, dt);
      layer6Sapphire.position.z = 2.45 * smoothExplode;
      layer5Bezel.position.z = 1.65 * smoothExplode;
      layer4Hands.position.z = 0.96 * smoothExplode;
      layer3SkeletonDial.position.z = 0.42 * smoothExplode;
      layer2Tourbillon.position.z = -0.06 * smoothExplode;
      layer1GearTrain.position.z = -0.78 * smoothExplode;
      layer0Case.position.z = -1.52 * smoothExplode;

      // Exploded alignment technical rings fade in when separated
      guideRingMat.opacity = smoothExplode > 0.05 ? Math.min(0.32, smoothExplode * 0.36) : 0;
      const layerZPositions = [
        layer0Case.position.z - 0.08,
        layer1GearTrain.position.z,
        layer2Tourbillon.position.z,
        layer3SkeletonDial.position.z,
        layer4Hands.position.z + 0.08,
        layer5Bezel.position.z + 0.06,
        layer6Sapphire.position.z + 0.24,
      ];
      guideRings[0].position.z =
        props.focusedLayer && props.focusedLayer >= 1 && props.focusedLayer <= 7
          ? layerZPositions[props.focusedLayer - 1]
          : layer6Sapphire.position.z + 0.32;
      guideRings[1].position.z = layer4Hands.position.z + 0.16;
      guideRings[2].position.z = layer1GearTrain.position.z - 0.04;
      guideRings[3].position.z = layer0Case.position.z - 0.12;

      // Gentle ambient museum levitation + smooth frame-rate-independent orbit drag damping
      const orbitAlpha = frameDamping(8.0, dt);
      orbitYaw += (orbitTargetYaw - orbitYaw) * orbitAlpha;
      orbitPitch += (orbitTargetPitch - orbitPitch) * orbitAlpha;
      const isManualDrag = dragMode !== 'none';
      const calmAmbient = isManualDrag || reducedMotion || props.movementPaused;
      const idleSway = calmAmbient ? 0 : Math.sin(realOscTime * 0.55) * 0.045;
      watchRoot.rotation.y = orbitYaw + idleSway;
      watchRoot.rotation.x = orbitPitch + (calmAmbient ? 0 : Math.cos(realOscTime * 0.45) * 0.018);

      // Report gravity tilt angle (0..90 deg) when user orbits the watch
      const tiltDeg = Math.round(
        Math.min(90, (Math.hypot(orbitYaw, orbitPitch) / 1.1) * 90),
      );
      if (Math.abs(tiltDeg - lastReportedTilt) >= 3) {
        lastReportedTilt = tiltDeg;
        props.onGravityTiltChange?.(tiltDeg);
      }

      // Smooth frame-rate-independent camera transition across all 7 macro presets + Magnet Lab view
      const camAlpha = frameDamping(5.2, dt);
      camera.position.lerp(camGoal.pos, camAlpha);
      camCurrentLook.lerp(camGoal.look, camAlpha);
      camera.lookAt(camCurrentLook);

      renderer.render(scene, camera);

      // Periodically project 6 o'clock Tourbillon world center to 2D CSS coords (for 10x Loupe snap target!)
      if (props.onTourbillonAnchorUpdate && now - lastAnchorReportMs > 180) {
        lastAnchorReportMs = now;
        tourbillonAnchor.getWorldPosition(tourbWorldPos);
        tourbWorldPos.project(camera);
        const w = container.clientWidth || 800;
        const h = container.clientHeight || 560;
        props.onTourbillonAnchorUpdate({
          x: (tourbWorldPos.x * 0.5 + 0.5) * w,
          y: (-tourbWorldPos.y * 0.5 + 0.5) * h,
        });
      }

      if (!isDisposed && shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    scheduleOrPause = () => {
      if (isDisposed) return;
      if (shouldRunRafLoop({ isVisible, isDocumentHidden: document.hidden })) {
        if (rafId === 0) {
          lastTimestamp = performance.now();
          fpsSampler.reset();
          lastPausedReported = false;
          rafId = window.requestAnimationFrame(animate);
        }
      } else {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        fpsSampler.reset();
        livePropsRef.current.onFpsTelemetry?.({ fps: 0, frameMs: 0, paused: true });
      }
    };

    const onVisibilityChange = () => {
      scheduleOrPause();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Render immediate first frame so initial screenshot is sharp even before next RAF
    renderer.render(scene, camera);
    scheduleOrPause();

    return () => {
      isDisposed = true;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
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

      livePropsRef.current.onCanvasReady?.(null);
      sceneUpdaterRef.current = null;
      magnetAssembly.dispose();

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
      casebackTexture?.dispose();
      genevaTex.dispose();
      forgedCarbonTex.dispose();
      leatherBumpTex.dispose();
      envMap.dispose();
      renderer.dispose();
    };
  }, []);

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
      aria-label="Interactive 3D Swiss Mechanical Tourbillon Watch"
    />
  );
}

export default TourbillonStage3D;
