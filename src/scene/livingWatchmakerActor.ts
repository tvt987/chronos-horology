import * as THREE from 'three';
import {
  ATELIER_PHASE_SPECS,
  interpolateWatchmakerPoseInto,
  type AtelierPhaseId,
  type WatchmakerActorPose,
} from '../engines/atelierActivityDirector';
import { mergeCompatibleGeometries, normalizePlanarBoxUVs } from './horologyShaders';

export interface LivingWatchmakerUpdateParams {
  phaseId: AtelierPhaseId;
  timeSec: number;
  dt: number;
  lumeNight: boolean;
  daylightSalon: boolean;
  explodeProgress: number;
  hideForCaseback: boolean;
  reducedMotion: boolean;
  movementPaused: boolean;
  frequencyHz: number;
}

export interface LivingWatchmakerAssembly {
  group: THREE.Group;
  update: (params: LivingWatchmakerUpdateParams) => void;
  dispose: () => void;
}

interface TwoBoneLimb {
  upper: THREE.Group;
  lower: THREE.Group;
  hand: THREE.Group;
  upperLen: number;
  lowerLen: number;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Draws the high-contrast backlit Witschi acoustic timegrapher OLED screen texture.
 * Called ONLY when the active Atelier phase changes (zero per-frame canvas cost).
 */
function renderWitschiScreenCanvas(
  canvas: HTMLCanvasElement,
  phaseId: AtelierPhaseId,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const spec = ATELIER_PHASE_SPECS[phaseId];

  // Deep matte obsidian-emerald OLED backdrop
  ctx.fillStyle = '#03100b';
  ctx.fillRect(0, 0, w, h);

  // Subtle calibration graticule grid
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.22)';
  ctx.lineWidth = 1;
  for (let gx = 24; gx < w; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 34);
    ctx.lineTo(gx, h - 36);
    ctx.stroke();
  }
  for (let gy = 48; gy < h - 34; gy += 22) {
    ctx.beginPath();
    ctx.moveTo(10, gy);
    ctx.lineTo(w - 10, gy);
    ctx.stroke();
  }

  // Top header bar
  ctx.fillStyle = '#072219';
  ctx.fillRect(0, 0, w, 32);
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 32);
  ctx.lineTo(w, 32);
  ctx.stroke();

  ctx.fillStyle = spec.accentHex;
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('WITSCHI', 10, 16);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(spec.rateDisplayText, w - 10, 16);

  // Center acoustic trace band (vivid signature per horological phase)
  const midY = 82;
  ctx.strokeStyle = spec.accentHex;
  ctx.fillStyle = spec.accentHex;

  if (phaseId === 'regulate-beat') {
    // Glowing converged dual-beat emerald COSC trace line
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.28)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(14, midY + 4);
    ctx.lineTo(w - 14, midY - 2);
    ctx.stroke();

    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(14, midY + 4);
    ctx.lineTo(w - 14, midY - 2);
    ctx.stroke();

    ctx.fillStyle = '#a7f3d0';
    for (let x = 20; x < w - 16; x += 14) {
      const t = (x - 20) / (w - 36);
      const y = midY + 4 - t * 6;
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  } else if (phaseId === 'gauss-shield') {
    // Smooth sapphire diamagnetic wave inside 15,000 G tolerance bands
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, midY - 19);
    ctx.lineTo(w - 14, midY - 19);
    ctx.moveTo(14, midY + 19);
    ctx.lineTo(w - 14, midY + 19);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 14; x <= w - 14; x += 4) {
      const y = midY + Math.sin(x * 0.08) * 12;
      if (x === 14) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (phaseId === 'geneva-seal') {
    // Champagne 18K certified hallmark flat-line trace
    ctx.strokeStyle = 'rgba(240, 204, 126, 0.32)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(14, midY);
    ctx.lineTo(w - 14, midY);
    ctx.stroke();

    ctx.strokeStyle = '#f0cc7e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(14, midY);
    ctx.lineTo(w - 14, midY);
    ctx.stroke();
  } else {
    // Loupe inspect: dual tick/tock acoustic dot stream ready for regulation
    for (let x = 16; x < w - 14; x += 12) {
      const t = (x - 16) / (w - 30);
      const y1 = midY - 7 - t * 6;
      const y2 = midY + 7 - t * 6;
      ctx.fillStyle = '#f0cc7e';
      ctx.fillRect(x - 2, y1 - 2, 4, 4);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(x - 2, y2 - 2, 4, 4);
    }
  }

  // Bottom status bar
  ctx.fillStyle = '#061912';
  ctx.fillRect(0, h - 38, w, 38);
  ctx.fillStyle = spec.accentHex;
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(spec.witschiHeadline, 10, h - 24);

  ctx.fillStyle = '#e6dfd1';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText(spec.witschiSubline, 10, h - 10);
}

/**
 * Constructs the Wave 18 Living World for the Geneva Tourbillon 3D Stage (ZERO PointLights):
 *  - Sculpted 3D Master Geneva Horologist ("Maître Horloger") seated calmly behind the walnut
 *    bench (warm bright open face, crisp 3D eyes/catchlights, arched brows, layered swept-back
 *    silver-streaked hair NEVER covering the face, 18K gold wire spectacles + articulated 10x
 *    brass ocular watchmaker loupe clipped over right eye, tailored alabaster Geneva atelier
 *    coat over navy waistcoat & emerald silk tie)
 *  - Analytical 2-bone articulated arms with seamless sculpted shoulder/elbow joints:
 *      * Right hand guides a gleaming Bergeon brass/steel micro-screwdriver & ruby-tipped
 *        tweezers visibly hovering beside the tourbillon balance bridge during Regulate Beat
 *      * Left hand steadies the brass calibration dial of the glowing 3D Witschi acoustic
 *        timegrapher display on the walnut bench (never obstructing the OLED trace screen!)
 *  - Sculpted antique brass & racing-emerald Geneva banker bench lamp (ZERO PointLights;
 *    emissive bulb tucked cleanly inside brass-capped shade + gossamer additive light cone)
 *  - Phase-synced emerald timing-beat pulse rings, sapphire Gauss shield orbital rings, and
 *    warm 18K champagne Poinçon de Genève verification halo!
 */
export function createLivingWatchmakerAssembly(
  isSoftware = false,
): LivingWatchmakerAssembly {
  const group = new THREE.Group();
  group.name = 'LivingGenevaWatchmakerWorld';

  const ownedTextures: THREE.Texture[] = [];

  // --------------------------------------------------------------------------
  // Shared Haute-Horlogerie & Human Sculpting Materials (Zero PointLights!)
  // --------------------------------------------------------------------------
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe6b494,
    emissive: 0x2c140a,
    emissiveIntensity: 0.06,
    roughness: 0.62,
    metalness: 0.02,
  });

  const cheekBlushMat = new THREE.MeshStandardMaterial({
    color: 0xd9947b,
    emissive: 0x2b100a,
    emissiveIntensity: 0.05,
    roughness: 0.68,
    metalness: 0.01,
  });

  const hairDarkMat = new THREE.MeshStandardMaterial({
    color: 0x262d36,
    roughness: 0.78,
    metalness: 0.05,
  });

  const hairSilverMat = new THREE.MeshStandardMaterial({
    color: 0xb8c4d2,
    roughness: 0.62,
    metalness: 0.1,
  });

  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf8fafc,
    emissiveIntensity: 0.28,
    roughness: 0.2,
    metalness: 0.0,
  });

  const irisMat = new THREE.MeshStandardMaterial({
    color: 0x22466b,
    emissive: 0x0c2138,
    emissiveIntensity: 0.22,
    roughness: 0.16,
    metalness: 0.08,
  });

  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x070b11,
    roughness: 0.12,
    metalness: 0.05,
  });

  const catchlightMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
  });

  const mouthMat = new THREE.MeshStandardMaterial({
    color: 0xa65449,
    emissive: 0x240b08,
    emissiveIntensity: 0.1,
    roughness: 0.52,
    metalness: 0.02,
  });

  const atelierCoatMat = new THREE.MeshStandardMaterial({
    color: 0xe8e2d5,
    emissive: 0x0e0d0a,
    emissiveIntensity: 0.04,
    roughness: 0.84,
    metalness: 0.02,
  });

  const coatTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd4ccb8,
    roughness: 0.8,
    metalness: 0.04,
  });

  const navyWaistcoatMat = new THREE.MeshStandardMaterial({
    color: 0x102336,
    roughness: 0.68,
    metalness: 0.08,
  });

  const emeraldTieMat = new THREE.MeshStandardMaterial({
    color: 0x0d523c,
    roughness: 0.44,
    metalness: 0.14,
  });

  const satinBrassMat = new THREE.MeshStandardMaterial({
    color: 0xdfb868,
    metalness: 0.91,
    roughness: 0.22,
  });

  const chromeSteelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.94,
    roughness: 0.16,
  });

  const anodizedDarkMat = new THREE.MeshStandardMaterial({
    color: 0x151b22,
    metalness: 0.78,
    roughness: 0.3,
  });

  const rubyTipMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    emissive: 0xf43f5e,
    emissiveIntensity: 0.82,
    metalness: 0.22,
    roughness: 0.12,
  });

  const leatherChairMat = new THREE.MeshStandardMaterial({
    color: 0x0e3628,
    roughness: 0.56,
    metalness: 0.08,
  });

  const loupeLensMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 0.36,
    metalness: 0.2,
    roughness: 0.08,
    transparent: true,
    opacity: 0.64,
  });

  const spectacleGlassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    metalness: 0.12,
    roughness: 0.06,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });

  // --------------------------------------------------------------------------
  // 1. Seated Geneva Leather Atelier Chair (Behind the bench at z = -3.42)
  // --------------------------------------------------------------------------
  const actorAnchor = new THREE.Group();
  actorAnchor.name = 'MaitreHorlogerAnchor';
  // Clean visual separation from 3H watch crown while maintaining effortless regulation reach
  actorAnchor.position.set(3.84, -2.77, -3.42);
  actorAnchor.rotation.y = -0.46;
  group.add(actorAnchor);

  const chairBackGeo = new THREE.BoxGeometry(1.75, 2.35, 0.26);
  chairBackGeo.translate(0, 1.38, -0.78);
  const chairCrestGeo = new THREE.CylinderGeometry(0.88, 0.88, 0.26, 20, 1, false, 0, Math.PI);
  chairCrestGeo.rotateZ(Math.PI / 2);
  chairCrestGeo.rotateY(Math.PI / 2);
  chairCrestGeo.scale(1.0, 0.42, 1.0);
  chairCrestGeo.translate(0, 2.55, -0.78);
  const chairBackMesh = new THREE.Mesh(
    mergeCompatibleGeometries([chairBackGeo, chairCrestGeo], 0.5),
    leatherChairMat,
  );
  chairBackMesh.receiveShadow = true;
  actorAnchor.add(chairBackMesh);

  const chairRimGeo = new THREE.TorusGeometry(0.92, 0.045, 8, 22, Math.PI);
  chairRimGeo.scale(0.98, 0.45, 1.0);
  chairRimGeo.translate(0, 2.55, -0.66);
  actorAnchor.add(new THREE.Mesh(chairRimGeo, satinBrassMat));

  // --------------------------------------------------------------------------
  // 2. Sculpted Master Geneva Horologist ("Maître Horloger")
  // --------------------------------------------------------------------------
  const spinePivot = new THREE.Group();
  spinePivot.position.set(0, 0.18, 0);
  actorAnchor.add(spinePivot);

  // Tailored Alabaster-Ivory Geneva Atelier Coat Torso
  const torsoPts = [
    new THREE.Vector2(0.01, -0.35),
    new THREE.Vector2(0.76, -0.35),
    new THREE.Vector2(0.84, 0.45),
    new THREE.Vector2(0.92, 1.45),
    new THREE.Vector2(0.98, 2.08),
    new THREE.Vector2(0.72, 2.36),
    new THREE.Vector2(0.32, 2.45),
    new THREE.Vector2(0.01, 2.45),
  ];
  const torsoGeo = normalizePlanarBoxUVs(
    new THREE.LatheGeometry(torsoPts, isSoftware ? 20 : 28),
    0.5,
  );
  torsoGeo.scale(1.04, 1.0, 0.64);
  const torsoMesh = new THREE.Mesh(torsoGeo, atelierCoatMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  spinePivot.add(torsoMesh);

  // Tailored Shoulder Yoke
  const shoulderBolsterGeo = new THREE.CapsuleGeometry(0.30, 1.38, 8, 16);
  shoulderBolsterGeo.rotateZ(Math.PI / 2);
  shoulderBolsterGeo.scale(1.0, 0.85, 0.88);
  shoulderBolsterGeo.translate(0, 2.18, 0.0);
  const shoulderBolster = new THREE.Mesh(shoulderBolsterGeo, atelierCoatMat);
  shoulderBolster.castShadow = true;
  spinePivot.add(shoulderBolster);

  // Deep Navy Waistcoat V-panel inside open atelier coat lapels
  const vestShape = new THREE.Shape();
  vestShape.moveTo(0, 0);
  vestShape.lineTo(0.42, 0.94);
  vestShape.lineTo(-0.42, 0.94);
  vestShape.closePath();
  const vestGeo = new THREE.ExtrudeGeometry(vestShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
  vestGeo.translate(0, 1.38, 0.54);
  spinePivot.add(new THREE.Mesh(vestGeo, navyWaistcoatMat));

  // Racing-Emerald Silk Tie & Knot
  const tieGeo = new THREE.BoxGeometry(0.14, 0.68, 0.05);
  tieGeo.translate(0, 1.94, 0.625);
  const tieKnotGeo = new THREE.BoxGeometry(0.15, 0.13, 0.07);
  tieKnotGeo.rotateZ(Math.PI / 4);
  tieKnotGeo.translate(0, 2.30, 0.635);
  spinePivot.add(
    new THREE.Mesh(mergeCompatibleGeometries([tieGeo, tieKnotGeo], 0.6), emeraldTieMat),
  );

  // Tailored Coat Lapels & Pocket Welts (subtle tonal contrast for sculpted fabric relief)
  const lapelLeftGeo = new THREE.BoxGeometry(0.24, 1.05, 0.09);
  lapelLeftGeo.rotateZ(-0.34);
  lapelLeftGeo.translate(0.34, 1.88, 0.58);
  const lapelRightGeo = new THREE.BoxGeometry(0.24, 1.05, 0.09);
  lapelRightGeo.rotateZ(0.34);
  lapelRightGeo.translate(-0.34, 1.88, 0.58);
  const pocketGeo = new THREE.BoxGeometry(0.34, 0.065, 0.045);
  pocketGeo.translate(0.56, 1.56, 0.58);
  const placketGeo = new THREE.BoxGeometry(0.055, 1.32, 0.035);
  placketGeo.translate(0, 0.72, 0.585);
  spinePivot.add(
    new THREE.Mesh(
      mergeCompatibleGeometries([lapelLeftGeo, lapelRightGeo, pocketGeo, placketGeo], 0.6),
      coatTrimMat,
    ),
  );

  // Brass Atelier Coat Buttons + Geneva Seal Lapel Crest Pin + Tie Bar
  const buttonParts: THREE.BufferGeometry[] = [];
  for (let b = 0; b < 3; b += 1) {
    const btn = new THREE.CylinderGeometry(0.042, 0.042, 0.032, 12);
    btn.rotateX(Math.PI / 2);
    btn.translate(0.06, 1.18 - b * 0.34, 0.61);
    buttonParts.push(btn);
  }
  const lapelPin = new THREE.TorusGeometry(0.062, 0.015, 8, 16);
  lapelPin.translate(0.56, 1.66, 0.60);
  buttonParts.push(lapelPin);
  const tieBar = new THREE.BoxGeometry(0.16, 0.022, 0.025);
  tieBar.translate(0, 1.92, 0.66);
  buttonParts.push(tieBar);
  spinePivot.add(new THREE.Mesh(mergeCompatibleGeometries(buttonParts, 0.6), satinBrassMat));

  // --------------------------------------------------------------------------
  // 2B. Neck & Expressive Open Bright Head (Layered Swept-Back Silver-Streaked Hair!)
  // --------------------------------------------------------------------------
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 2.48, 0.04);
  spinePivot.add(neckPivot);

  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.25, 0.42, 16),
    skinMat,
  );
  neckMesh.position.y = 0.16;
  neckPivot.add(neckMesh);

  const collarRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.285, 0.32, 0.22, 18),
    atelierCoatMat,
  );
  collarRing.position.y = 0.06;
  neckPivot.add(collarRing);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.78, 0.04);
  neckPivot.add(headGroup);

  // Refined European Cranium + Sculpted Chin/Jawline
  const craniumPart = new THREE.SphereGeometry(0.52, isSoftware ? 22 : 30, isSoftware ? 16 : 22);
  craniumPart.scale(0.93, 1.05, 0.96);
  const jawPart = new THREE.SphereGeometry(0.36, 16, 12);
  jawPart.scale(0.96, 0.88, 0.92);
  jawPart.translate(0, -0.25, 0.06);
  const earGeoL = new THREE.SphereGeometry(0.105, 10, 8);
  earGeoL.scale(0.45, 1.15, 0.72);
  earGeoL.translate(0.49, -0.02, 0.02);
  const earGeoR = new THREE.SphereGeometry(0.105, 10, 8);
  earGeoR.scale(0.45, 1.15, 0.72);
  earGeoR.translate(-0.49, -0.02, 0.02);
  const noseBridge = new THREE.CapsuleGeometry(0.042, 0.145, 6, 10);
  noseBridge.rotateX(-0.24);
  noseBridge.translate(0, -0.015, 0.515);
  const noseTip = new THREE.SphereGeometry(0.05, 10, 8);
  noseTip.scale(1.12, 0.86, 0.92);
  noseTip.translate(0, -0.082, 0.545);

  const headSkinMesh = new THREE.Mesh(
    mergeCompatibleGeometries([craniumPart, jawPart, earGeoL, earGeoR, noseBridge, noseTip]),
    skinMat,
  );
  headSkinMesh.castShadow = true;
  headGroup.add(headSkinMesh);

  // Subtle warm cheeks
  const cheekL = new THREE.SphereGeometry(0.115, 10, 8);
  cheekL.scale(1.15, 0.72, 0.45);
  cheekL.translate(0.25, -0.08, 0.42);
  const cheekR = new THREE.SphereGeometry(0.115, 10, 8);
  cheekR.scale(1.15, 0.72, 0.45);
  cheekR.translate(-0.25, -0.08, 0.42);
  headGroup.add(new THREE.Mesh(mergeCompatibleGeometries([cheekL, cheekR]), cheekBlushMat));

  // CRITICAL FACE CRAFT: Natural sculpted swept-back Geneva gentleman hair!
  // Dome strictly uses thetaLength = 0.47*PI <= 0.5*PI, rotation.x = -0.56, z = -0.08
  // with organic swept side-part crown + temple framing — forehead & eyes 100% open & bright!
  const hairCrownGeo = new THREE.SphereGeometry(
    0.555,
    isSoftware ? 20 : 26,
    14,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.47,
  );
  hairCrownGeo.scale(0.98, 0.96, 0.98);
  hairCrownGeo.rotateX(-0.56);
  hairCrownGeo.translate(0, 0.08, -0.08);

  const hairBackGeo = new THREE.SphereGeometry(0.52, 18, 12);
  hairBackGeo.scale(0.98, 0.94, 0.84);
  hairBackGeo.translate(0, -0.01, -0.15);

  // Natural combed side-swept top wave high above forehead (y = +0.46, NEVER near brows!)
  const sweptWaveL = new THREE.CapsuleGeometry(0.115, 0.36, 6, 12);
  sweptWaveL.rotateZ(Math.PI / 2 - 0.16);
  sweptWaveL.rotateY(-0.22);
  sweptWaveL.translate(0.12, 0.46, 0.12);
  const sweptWaveR = new THREE.CapsuleGeometry(0.105, 0.30, 6, 12);
  sweptWaveR.rotateZ(Math.PI / 2 + 0.24);
  sweptWaveR.rotateY(0.24);
  sweptWaveR.translate(-0.18, 0.44, 0.10);

  // Sculpted side hair framing ears (strictly at x = ±0.46, z = -0.04..+0.08, never on front face)
  const hairSideL = new THREE.CapsuleGeometry(0.095, 0.30, 6, 10);
  hairSideL.rotateX(0.22);
  hairSideL.translate(0.46, 0.14, -0.02);
  const hairSideR = new THREE.CapsuleGeometry(0.095, 0.30, 6, 10);
  hairSideR.rotateX(0.22);
  hairSideR.translate(-0.46, 0.14, -0.02);

  headGroup.add(
    new THREE.Mesh(
      mergeCompatibleGeometries([
        hairCrownGeo,
        hairBackGeo,
        sweptWaveL,
        sweptWaveR,
        hairSideL,
        hairSideR,
      ]),
      hairDarkMat,
    ),
  );

  // Distinguished silver-grey temple streaks & combed top accent
  const silverSideL = new THREE.CapsuleGeometry(0.068, 0.22, 6, 10);
  silverSideL.rotateX(0.28);
  silverSideL.translate(0.47, 0.05, 0.04);
  const silverSideR = new THREE.CapsuleGeometry(0.068, 0.22, 6, 10);
  silverSideR.rotateX(0.28);
  silverSideR.translate(-0.47, 0.05, 0.04);
  const silverTopStreak = new THREE.CapsuleGeometry(0.055, 0.28, 6, 10);
  silverTopStreak.rotateZ(Math.PI / 2 - 0.15);
  silverTopStreak.rotateY(-0.18);
  silverTopStreak.translate(0.16, 0.45, 0.20);
  headGroup.add(
    new THREE.Mesh(
      mergeCompatibleGeometries([silverSideL, silverSideR, silverTopStreak]),
      hairSilverMat,
    ),
  );

  // Expressive 3D Eyes (White Sclera + Deep Hazel-Sapphire Iris + Dark Pupil + White Catchlight)
  const buildEye = (xSign: 1 | -1): THREE.Group => {
    const eyePivot = new THREE.Group();
    eyePivot.position.set(xSign * 0.178, 0.058, 0.442);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), scleraMat);
    sclera.scale.set(1.06, 0.92, 0.78);
    eyePivot.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), irisMat);
    iris.scale.set(1.0, 1.0, 0.42);
    iris.position.set(0, 0, 0.047);
    eyePivot.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), pupilMat);
    pupil.scale.set(1.0, 1.0, 0.35);
    pupil.position.set(0, 0, 0.061);
    eyePivot.add(pupil);

    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), catchlightMat);
    catchlight.position.set(0.017, 0.018, 0.067);
    eyePivot.add(catchlight);

    return eyePivot;
  };
  const leftEyeGroup = buildEye(1);
  const rightEyeGroup = buildEye(-1);
  headGroup.add(leftEyeGroup, rightEyeGroup);

  // Sculpted Arched Dark-Charcoal Eyebrows
  const browCurveL = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0.08, 0.182, 0.482),
    new THREE.Vector3(0.185, 0.222, 0.492),
    new THREE.Vector3(0.295, 0.178, 0.442),
  );
  const browCurveR = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.08, 0.182, 0.482),
    new THREE.Vector3(-0.185, 0.222, 0.492),
    new THREE.Vector3(-0.295, 0.178, 0.442),
  );
  headGroup.add(
    new THREE.Mesh(
      mergeCompatibleGeometries([
        new THREE.TubeGeometry(browCurveL, 12, 0.022, 6, false),
        new THREE.TubeGeometry(browCurveR, 12, 0.022, 6, false),
      ]),
      hairDarkMat,
    ),
  );

  // Distinguished Neatly Trimmed Charcoal-Silver Geneva Mustache
  const stacheCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.175, -0.172, 0.475),
    new THREE.Vector3(0, -0.13, 0.532),
    new THREE.Vector3(0.175, -0.172, 0.475),
  );
  headGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(stacheCurve, 14, 0.025, 6, false), hairDarkMat),
  );

  // Calm Warm Smiling Mouth
  const smileCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.12, -0.222, 0.466),
    new THREE.Vector3(0, -0.262, 0.502),
    new THREE.Vector3(0.12, -0.222, 0.466),
  );
  headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 14, 0.02, 6, false), mouthMat));

  // --------------------------------------------------------------------------
  // 2C. Refined 18K Gold Wire Spectacles + Clip-On 10x Brass Ocular Loupe (Right Eye)
  // --------------------------------------------------------------------------
  const rimL = new THREE.TorusGeometry(0.14, 0.012, 8, 24);
  rimL.translate(0.184, 0.056, 0.538);
  const rimR = new THREE.TorusGeometry(0.14, 0.012, 8, 24);
  rimR.translate(-0.184, 0.056, 0.538);
  const bridgeCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.048, 0.068, 0.544),
    new THREE.Vector3(0, 0.095, 0.562),
    new THREE.Vector3(0.048, 0.068, 0.544),
  );
  const bridgeGeo = new THREE.TubeGeometry(bridgeCurve, 8, 0.01, 6, false);
  const templeL = new THREE.CylinderGeometry(0.009, 0.009, 0.52, 6);
  templeL.rotateX(Math.PI / 2);
  templeL.rotateY(0.28);
  templeL.translate(0.40, 0.06, 0.29);
  const templeR = new THREE.CylinderGeometry(0.009, 0.009, 0.52, 6);
  templeR.rotateX(Math.PI / 2);
  templeR.rotateY(-0.28);
  templeR.translate(-0.40, 0.06, 0.29);
  headGroup.add(
    new THREE.Mesh(
      mergeCompatibleGeometries([rimL, rimR, bridgeGeo, templeL, templeR]),
      satinBrassMat,
    ),
  );

  const lensL = new THREE.CircleGeometry(0.13, 20);
  lensL.translate(0.184, 0.056, 0.534);
  const lensR = new THREE.CircleGeometry(0.13, 20);
  lensR.translate(-0.184, 0.056, 0.534);
  headGroup.add(new THREE.Mesh(mergeCompatibleGeometries([lensL, lensR]), spectacleGlassMat));

  // Articulated 10x Brass Ocular Watchmaker Loupe clipped over RIGHT eye (x = -0.184)
  const loupePivot = new THREE.Group();
  loupePivot.position.set(-0.184, 0.194, 0.548);
  headGroup.add(loupePivot);

  const loupeHingeBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.12, 10),
    satinBrassMat,
  );
  loupeHingeBar.rotation.z = Math.PI / 2;
  loupePivot.add(loupeHingeBar);

  const loupeBodyGroup = new THREE.Group();
  loupeBodyGroup.position.set(0, -0.138, 0.024);
  loupePivot.add(loupeBodyGroup);

  const loupeBarrelPts = [
    new THREE.Vector2(0.118, 0.0),
    new THREE.Vector2(0.124, 0.05),
    new THREE.Vector2(0.108, 0.14),
    new THREE.Vector2(0.095, 0.21),
    new THREE.Vector2(0.103, 0.245),
    new THREE.Vector2(0.086, 0.26),
  ];
  const loupeBarrelGeo = new THREE.LatheGeometry(loupeBarrelPts, 20);
  loupeBarrelGeo.rotateX(Math.PI / 2);
  loupeBodyGroup.add(new THREE.Mesh(loupeBarrelGeo, anodizedDarkMat));

  const loupeRearCollar = new THREE.TorusGeometry(0.122, 0.016, 8, 22);
  loupeRearCollar.translate(0, 0, 0.03);
  const loupeFrontBezel = new THREE.TorusGeometry(0.10, 0.016, 8, 22);
  loupeFrontBezel.translate(0, 0, 0.24);
  loupeBodyGroup.add(
    new THREE.Mesh(mergeCompatibleGeometries([loupeRearCollar, loupeFrontBezel]), satinBrassMat),
  );

  const loupeOpticLens = new THREE.Mesh(
    new THREE.SphereGeometry(0.086, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
    loupeLensMat,
  );
  loupeOpticLens.rotation.x = Math.PI / 2;
  loupeOpticLens.position.z = 0.215;
  loupeBodyGroup.add(loupeOpticLens);

  const loupeGlintMat = new THREE.MeshBasicMaterial({
    color: 0xe8c97e,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const loupeGlintRing = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.008, 8, 20), loupeGlintMat);
  loupeGlintRing.position.z = 0.26;
  loupeBodyGroup.add(loupeGlintRing);

  // --------------------------------------------------------------------------
  // 3. Articulated 2-Bone Arms with Seamless Sculpted Shoulder & Elbow Joints
  // --------------------------------------------------------------------------
  const buildArticulatedArm = (
    shoulderPos: THREE.Vector3,
    upperLen: number,
    lowerLen: number,
  ): TwoBoneLimb => {
    const upper = new THREE.Group();
    upper.position.copy(shoulderPos);
    spinePivot.add(upper);

    // Smooth shoulder cap + upper sleeve (merged into 1 clean draw call)
    const shoulderCap = new THREE.SphereGeometry(0.245, 14, 10);
    const upperSleeveGeo = new THREE.CapsuleGeometry(0.21, Math.max(0.2, upperLen - 0.34), 8, 14);
    upperSleeveGeo.translate(0, upperLen * 0.5, 0);
    const elbowCap = new THREE.SphereGeometry(0.20, 12, 10);
    elbowCap.translate(0, upperLen, 0);
    const upperMesh = new THREE.Mesh(
      mergeCompatibleGeometries([shoulderCap, upperSleeveGeo, elbowCap]),
      atelierCoatMat,
    );
    upperMesh.castShadow = true;
    upper.add(upperMesh);

    const lower = new THREE.Group();
    lower.position.set(0, upperLen, 0);
    upper.add(lower);

    const lowerSleeveGeo = new THREE.CapsuleGeometry(0.17, Math.max(0.2, lowerLen - 0.30), 8, 14);
    lowerSleeveGeo.translate(0, lowerLen * 0.46, 0);
    const cuffGeo = new THREE.CylinderGeometry(0.175, 0.165, 0.16, 14);
    cuffGeo.translate(0, lowerLen - 0.11, 0);
    const lowerMesh = new THREE.Mesh(
      mergeCompatibleGeometries([lowerSleeveGeo, cuffGeo]),
      atelierCoatMat,
    );
    lowerMesh.castShadow = true;
    lower.add(lowerMesh);

    const cufflink = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), satinBrassMat);
    cufflink.position.set(0.17, lowerLen - 0.11, 0);
    lower.add(cufflink);

    const hand = new THREE.Group();
    hand.position.set(0, lowerLen, 0);
    lower.add(hand);

    // Sculpted horologist hand palm + curled precision fingers
    const palm = new THREE.SphereGeometry(0.14, 12, 10);
    palm.scale(0.88, 1.15, 0.55);
    palm.translate(0, 0.11, 0);
    const thumb = new THREE.CapsuleGeometry(0.038, 0.14, 6, 8);
    thumb.rotateZ(0.52);
    thumb.rotateX(0.28);
    thumb.translate(-0.10, 0.15, 0.06);
    const finger1 = new THREE.CapsuleGeometry(0.032, 0.18, 6, 8);
    finger1.rotateX(0.32);
    finger1.translate(-0.04, 0.25, 0.05);
    const finger2 = new THREE.CapsuleGeometry(0.031, 0.18, 6, 8);
    finger2.rotateX(0.42);
    finger2.translate(0.03, 0.24, 0.04);
    const finger3 = new THREE.CapsuleGeometry(0.028, 0.15, 6, 8);
    finger3.rotateX(0.55);
    finger3.translate(0.09, 0.21, 0.02);

    hand.add(
      new THREE.Mesh(
        mergeCompatibleGeometries([palm, thumb, finger1, finger2, finger3]),
        skinMat,
      ),
    );

    return { upper, lower, hand, upperLen, lowerLen };
  };

  // Character's RIGHT arm is on local -X (reaches beside the spinning 3D Tourbillon!)
  const rightArm = buildArticulatedArm(new THREE.Vector3(-0.96, 2.22, 0.08), 1.66, 1.56);
  // Character's LEFT arm is on local +X (steadies the Witschi Timegrapher rotary dial!)
  const leftArm = buildArticulatedArm(new THREE.Vector3(0.96, 2.22, 0.08), 1.52, 1.44);

  // --------------------------------------------------------------------------
  // 3B. Precision Horology Tools in Right Hand:
  //     1) Gleaming Bergeon Brass/Steel Micro-Screwdriver
  //     2) Ruby-Tipped Non-Magnetic Horology Tweezers
  // --------------------------------------------------------------------------
  const toolGroup = new THREE.Group();
  toolGroup.position.set(-0.04, 0.24, 0.08);
  rightArm.hand.add(toolGroup);

  const driverGroup = new THREE.Group();
  toolGroup.add(driverGroup);

  const driverCap = new THREE.CylinderGeometry(0.082, 0.066, 0.09, 12);
  driverCap.translate(0, -0.38, 0);
  const driverBody = new THREE.CylinderGeometry(0.052, 0.048, 0.72, 14);
  driverBody.translate(0, 0.02, 0);
  const driverCollar = new THREE.CylinderGeometry(0.064, 0.064, 0.10, 14);
  driverCollar.translate(0, 0.26, 0);
  driverGroup.add(
    new THREE.Mesh(
      mergeCompatibleGeometries([driverCap, driverBody, driverCollar]),
      satinBrassMat,
    ),
  );

  const driverBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.056, 0.07, 12),
    emeraldTieMat,
  );
  driverBand.position.y = -0.14;
  driverGroup.add(driverBand);

  const bladeShaft = new THREE.CylinderGeometry(0.018, 0.036, 0.74, 12);
  bladeShaft.translate(0, 0.72, 0);
  const bladeTip = new THREE.BoxGeometry(0.052, 0.16, 0.014);
  bladeTip.translate(0, 1.12, 0);
  driverGroup.add(
    new THREE.Mesh(mergeCompatibleGeometries([bladeShaft, bladeTip]), chromeSteelMat),
  );

  // Ruby-Tipped Anti-Magnetic Tweezers paired at crisp readable horologist angle
  const tweezersGroup = new THREE.Group();
  tweezersGroup.position.set(0.13, 0.04, 0.04);
  tweezersGroup.rotation.set(0.04, 0.10, -0.22);
  toolGroup.add(tweezersGroup);

  const prongA = new THREE.BoxGeometry(0.022, 0.96, 0.036);
  prongA.rotateZ(0.052);
  prongA.translate(-0.026, 0.46, 0);
  const prongB = new THREE.BoxGeometry(0.022, 0.96, 0.036);
  prongB.rotateZ(-0.052);
  prongB.translate(0.026, 0.46, 0);
  const tweezerHeel = new THREE.BoxGeometry(0.072, 0.13, 0.038);
  tweezerHeel.translate(0, -0.04, 0);
  tweezersGroup.add(
    new THREE.Mesh(mergeCompatibleGeometries([prongA, prongB, tweezerHeel]), chromeSteelMat),
  );

  const rubyTipA = new THREE.ConeGeometry(0.024, 0.14, 8);
  rubyTipA.translate(-0.01, 0.99, 0);
  const rubyTipB = new THREE.ConeGeometry(0.024, 0.14, 8);
  rubyTipB.translate(0.01, 0.99, 0);
  tweezersGroup.add(new THREE.Mesh(mergeCompatibleGeometries([rubyTipA, rubyTipB]), rubyTipMat));

  // Precision regulation indicator ring at screwdriver tip (active during Regulate Beat!)
  const tipSparkMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tipSparkRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.016, 8, 22), tipSparkMat);
  tipSparkRing.position.set(0, 1.20, 0);
  driverGroup.add(tipSparkRing);

  // --------------------------------------------------------------------------
  // 4. 3D Glowing Witschi Acoustic Timegrapher Display on Walnut Bench
  // --------------------------------------------------------------------------
  const witschiGroup = new THREE.Group();
  witschiGroup.name = 'BenchWitschiTimegrapher3D';
  witschiGroup.position.set(5.26, -2.77, -1.25);
  witschiGroup.rotation.y = -0.64;
  group.add(witschiGroup);

  const consoleBase = new THREE.BoxGeometry(1.62, 0.24, 1.06);
  consoleBase.translate(0, 0.12, 0);
  const consoleHood = new THREE.BoxGeometry(1.52, 0.76, 0.68);
  consoleHood.rotateX(-0.28);
  consoleHood.translate(0, 0.52, -0.06);
  const witschiChassis = new THREE.Mesh(
    mergeCompatibleGeometries([consoleBase, consoleHood], 0.5),
    anodizedDarkMat,
  );
  witschiChassis.castShadow = true;
  witschiChassis.receiveShadow = true;
  witschiGroup.add(witschiChassis);

  const brassRailL = new THREE.BoxGeometry(0.06, 0.80, 0.72);
  brassRailL.rotateX(-0.28);
  brassRailL.translate(-0.77, 0.52, -0.06);
  const brassRailR = new THREE.BoxGeometry(0.06, 0.80, 0.72);
  brassRailR.rotateX(-0.28);
  brassRailR.translate(0.77, 0.52, -0.06);
  const brassFoot = new THREE.BoxGeometry(1.68, 0.05, 1.12);
  brassFoot.translate(0, 0.025, 0);
  witschiGroup.add(
    new THREE.Mesh(mergeCompatibleGeometries([brassRailL, brassRailR, brassFoot], 0.6), satinBrassMat),
  );

  // Rotary brass calibration dial placed on right side deck (where left hand steadies it!)
  const witschiDialPivot = new THREE.Group();
  witschiDialPivot.position.set(0.56, 0.24, 0.36);
  witschiGroup.add(witschiDialPivot);

  const dialKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.13, 0.12, 18),
    satinBrassMat,
  );
  dialKnob.position.y = 0.06;
  witschiDialPivot.add(dialKnob);

  // Matte Anti-Glare Backlit OLED Screen CanvasTexture (ZERO specular washout!)
  const witschiCanvas = document.createElement('canvas');
  witschiCanvas.width = 256;
  witschiCanvas.height = 160;
  renderWitschiScreenCanvas(witschiCanvas, 'loupe-inspect');

  const witschiTex = new THREE.CanvasTexture(witschiCanvas);
  witschiTex.colorSpace = THREE.SRGBColorSpace;
  ownedTextures.push(witschiTex);

  const witschiScreenMat = new THREE.MeshStandardMaterial({
    color: 0x0a0f0d,
    map: witschiTex,
    emissive: 0xffffff,
    emissiveMap: witschiTex,
    emissiveIntensity: 1.18,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const witschiScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.66), witschiScreenMat);
  witschiScreen.position.set(0, 0.56, 0.295);
  witschiScreen.rotation.x = -0.28;
  witschiGroup.add(witschiScreen);

  // Synchronized 4Hz Emerald Timing-Beat LED indicator on console bezel
  const beatLedMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.1,
  });
  const beatLedMesh = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), beatLedMat);
  beatLedMesh.position.set(-0.56, 0.26, 0.38);
  witschiGroup.add(beatLedMesh);

  const witschiGlowMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const witschiGlowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.88, 24), witschiGlowMat);
  witschiGlowDisc.rotation.x = -Math.PI / 2;
  witschiGlowDisc.position.set(0, 0.022, 0.56);
  witschiGroup.add(witschiGlowDisc);

  // --------------------------------------------------------------------------
  // 5. Articulated Brass & Racing-Emerald Geneva Bench Lamp (ZERO PointLights!)
  // --------------------------------------------------------------------------
  const lampGroup = new THREE.Group();
  lampGroup.name = 'GenevaAtelierBenchLamp';
  lampGroup.position.set(-5.05, -2.77, -2.18);
  lampGroup.rotation.y = 0.42;
  group.add(lampGroup);

  const lampBasePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.76, 0),
    new THREE.Vector2(0.72, 0.10),
    new THREE.Vector2(0.54, 0.18),
    new THREE.Vector2(0.22, 0.24),
    new THREE.Vector2(0.14, 0.36),
    new THREE.Vector2(0, 0.36),
  ];
  const lampBaseGeo = new THREE.LatheGeometry(lampBasePts, 24);
  const lampArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.32, 0),
    new THREE.Vector3(-0.32, 2.35, -0.18),
    new THREE.Vector3(0.45, 4.42, 0.28),
    new THREE.Vector3(1.62, 4.65, 0.85),
  ]);
  const lampArmGeo = new THREE.TubeGeometry(lampArmCurve, 26, 0.068, 10, false);
  const lampBrassMesh = new THREE.Mesh(
    mergeCompatibleGeometries([lampBaseGeo, lampArmGeo], 0.5),
    satinBrassMat,
  );
  lampBrassMesh.castShadow = true;
  lampBrassMesh.receiveShadow = true;
  lampGroup.add(lampBrassMesh);

  // Classic Brass-Capped Racing-Emerald Glass Atelier Banker Shade
  const shadeHeadGroup = new THREE.Group();
  shadeHeadGroup.position.set(1.66, 4.60, 0.88);
  shadeHeadGroup.rotation.set(0.18, -0.25, -0.44);
  lampGroup.add(shadeHeadGroup);

  const emeraldShadeMat = new THREE.MeshStandardMaterial({
    color: 0x0f5c41,
    emissive: 0x062d20,
    emissiveIntensity: 0.46,
    roughness: 0.2,
    metalness: 0.22,
    side: THREE.DoubleSide,
  });
  const shadeGeo = new THREE.CylinderGeometry(0.46, 0.46, 1.34, 18, 1, true, 0, Math.PI);
  shadeGeo.rotateZ(Math.PI / 2);
  shadeGeo.rotateX(-Math.PI / 2);
  shadeHeadGroup.add(new THREE.Mesh(shadeGeo, emeraldShadeMat));

  // Brass end-plates capping the emerald banker shade cleanly so the bulb stays tucked inside!
  const endCapL = new THREE.CircleGeometry(0.46, 16, 0, Math.PI);
  endCapL.rotateY(-Math.PI / 2);
  endCapL.translate(-0.67, 0, 0);
  const endCapR = new THREE.CircleGeometry(0.46, 16, 0, Math.PI);
  endCapR.rotateY(Math.PI / 2);
  endCapR.translate(0.67, 0, 0);
  shadeHeadGroup.add(
    new THREE.Mesh(mergeCompatibleGeometries([endCapL, endCapR]), satinBrassMat),
  );

  // Warm recessed emissive reflector tucked cleanly inside the shade
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffdf9e,
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.0,
  });
  const lampBulbTube = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.085, 0.78, 6, 12),
    lampBulbMat,
  );
  lampBulbTube.rotation.z = Math.PI / 2;
  lampBulbTube.position.set(0, 0.12, -0.02);
  shadeHeadGroup.add(lampBulbTube);

  const lampConeMat = new THREE.MeshBasicMaterial({
    color: 0xffdf9c,
    transparent: true,
    opacity: 0.055,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const lampConeGeo = new THREE.ConeGeometry(2.35, 5.2, 24, 1, true);
  lampConeGeo.translate(0, -2.6, 0);
  const lampConeMesh = new THREE.Mesh(lampConeGeo, lampConeMat);
  lampConeMesh.position.y = -0.04;
  shadeHeadGroup.add(lampConeMesh);

  const benchHaloMat = new THREE.MeshBasicMaterial({
    color: 0xf4d38d,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const benchHaloDisc = new THREE.Mesh(new THREE.RingGeometry(1.1, 2.85, 36), benchHaloMat);
  benchHaloDisc.rotation.x = -Math.PI / 2;
  benchHaloDisc.position.set(0, -2.705, -0.35);
  group.add(benchHaloDisc);

  // --------------------------------------------------------------------------
  // 6. Phase-Synced Precision Inspection Rings Around the Spinning 3D Tourbillon
  // --------------------------------------------------------------------------
  const fxGroup = new THREE.Group();
  fxGroup.name = 'AtelierPhaseInspectionEffects';
  group.add(fxGroup);

  // 6A. Crisp Precision Emerald Timing-Beat Pulse Rings at Tourbillon (0, -0.78, 0.34)
  const beatRingOuterMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beatRingInnerMat = new THREE.MeshBasicMaterial({
    color: 0xf0cc7e,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beatRingOuter = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.020, 8, 40),
    beatRingOuterMat,
  );
  beatRingOuter.position.set(0, -0.78, 0.34);
  const beatRingInner = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.014, 8, 36),
    beatRingInnerMat,
  );
  beatRingInner.position.set(0, -0.78, 0.35);
  fxGroup.add(beatRingOuter, beatRingInner);

  // 6B. Protective Sapphire Magnetic Field Rings (Gauss Shield Phase)
  const gaussShieldGroup = new THREE.Group();
  gaussShieldGroup.position.set(0, 0, 0);
  fxGroup.add(gaussShieldGroup);

  const gaussRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const gaussRings: THREE.Mesh[] = [];
  const gaussConfigs: Array<{ r: number; tube: number; rx: number; ry: number }> = [
    { r: 2.38, tube: 0.022, rx: 0.42, ry: 0.25 },
    { r: 2.64, tube: 0.018, rx: -0.58, ry: 0.65 },
    { r: 2.88, tube: 0.016, rx: 0.85, ry: -0.42 },
  ];
  gaussConfigs.forEach((cfg) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r, cfg.tube, 8, isSoftware ? 36 : 52),
      gaussRingMat,
    );
    ring.rotation.set(cfg.rx, cfg.ry, 0);
    gaussShieldGroup.add(ring);
    gaussRings.push(ring);
  });

  // 6C. Warm 18K Champagne Geneva Seal ("Poinçon de Genève") Verification Halo
  const sealHaloGroup = new THREE.Group();
  sealHaloGroup.position.set(0, 0, 0.20);
  fxGroup.add(sealHaloGroup);

  const sealHaloMat = new THREE.MeshBasicMaterial({
    color: 0xf4d38d,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sealOuterRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.38, 0.026, 8, isSoftware ? 40 : 56),
    sealHaloMat,
  );
  const sealInnerRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.22, 0.014, 8, isSoftware ? 36 : 48),
    sealHaloMat,
  );
  sealHaloGroup.add(sealOuterRing, sealInnerRing);

  const sealTickGeo = new THREE.BoxGeometry(0.03, 0.20, 0.012);
  const sealTicksInstanced = new THREE.InstancedMesh(sealTickGeo, sealHaloMat, 12);
  const sealDummy = new THREE.Object3D();
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI * 2) / 12;
    sealDummy.position.set(Math.cos(a) * 2.54, Math.sin(a) * 2.54, 0);
    sealDummy.rotation.set(0, 0, a - Math.PI / 2);
    sealDummy.scale.setScalar(1);
    sealDummy.updateMatrix();
    sealTicksInstanced.setMatrixAt(i, sealDummy.matrix);
  }
  sealTicksInstanced.instanceMatrix.needsUpdate = true;
  sealHaloGroup.add(sealTicksInstanced);

  // --------------------------------------------------------------------------
  // Pre-allocated Scratch Math Objects for Zero-Allocation 2-Bone Analytical IK
  // --------------------------------------------------------------------------
  const ikTargetSpine = new THREE.Vector3();
  const ikShoulderToTarget = new THREE.Vector3();
  const ikDir = new THREE.Vector3();
  const ikPoleProj = new THREE.Vector3();
  const ikBendAxis = new THREE.Vector3();
  const ikElbowPos = new THREE.Vector3();
  const ikUpperVec = new THREE.Vector3();
  const ikLowerVec = new THREE.Vector3();
  const ikUpperQuat = new THREE.Quaternion();
  const ikLowerWorldQuat = new THREE.Quaternion();
  const ikInvUpperQuat = new THREE.Quaternion();
  const ikHandAimSpine = new THREE.Vector3();
  const ikHandDirSpine = new THREE.Vector3();
  const ikHandQuat = new THREE.Quaternion();
  const ikInvLowerQuat = new THREE.Quaternion();
  const spineWorldMatInv = new THREE.Matrix4();

  const rightTargetWorld = new THREE.Vector3();
  const rightAimWorld = new THREE.Vector3();
  const rightPoleSpine = new THREE.Vector3(-0.78, -0.68, -0.30).normalize();

  const leftTargetWorld = new THREE.Vector3();
  const leftAimWorld = new THREE.Vector3();
  const leftPoleSpine = new THREE.Vector3(0.82, -0.64, -0.20).normalize();

  const solveTwoBoneArm = (
    arm: TwoBoneLimb,
    worldWristTarget: THREE.Vector3,
    worldHandAimTarget: THREE.Vector3,
    poleDirSpine: THREE.Vector3,
  ) => {
    ikTargetSpine.copy(worldWristTarget).applyMatrix4(spineWorldMatInv);
    ikShoulderToTarget.subVectors(ikTargetSpine, arm.upper.position);

    const rawDist = ikShoulderToTarget.length();
    const minDist = Math.abs(arm.upperLen - arm.lowerLen) + 0.08;
    const maxDist = arm.upperLen + arm.lowerLen - 0.05;
    const d = Math.max(minDist, Math.min(maxDist, rawDist));

    if (rawDist < 1e-4) return;
    ikDir.copy(ikShoulderToTarget).divideScalar(rawDist);

    const cosA =
      (arm.upperLen * arm.upperLen + d * d - arm.lowerLen * arm.lowerLen) /
      (2 * arm.upperLen * d);
    const clampedCos = Math.max(-0.999, Math.min(0.999, cosA));
    const sinA = Math.sqrt(Math.max(0, 1 - clampedCos * clampedCos));

    const dotPole = poleDirSpine.dot(ikDir);
    ikPoleProj.copy(poleDirSpine).addScaledVector(ikDir, -dotPole);
    if (ikPoleProj.lengthSq() < 1e-5) {
      ikBendAxis.set(0, -1, 0);
    } else {
      ikBendAxis.copy(ikPoleProj).normalize();
    }

    ikElbowPos
      .copy(arm.upper.position)
      .addScaledVector(ikDir, arm.upperLen * clampedCos)
      .addScaledVector(ikBendAxis, arm.upperLen * sinA);

    ikUpperVec.subVectors(ikElbowPos, arm.upper.position).normalize();
    ikUpperQuat.setFromUnitVectors(Y_AXIS, ikUpperVec);
    arm.upper.quaternion.copy(ikUpperQuat);

    ikLowerVec
      .copy(arm.upper.position)
      .addScaledVector(ikDir, d)
      .sub(ikElbowPos)
      .normalize();
    ikLowerWorldQuat.setFromUnitVectors(Y_AXIS, ikLowerVec);
    ikInvUpperQuat.copy(ikUpperQuat).invert();
    arm.lower.quaternion.copy(ikInvUpperQuat).multiply(ikLowerWorldQuat);

    ikHandAimSpine.copy(worldHandAimTarget).applyMatrix4(spineWorldMatInv);
    ikHandDirSpine.subVectors(ikHandAimSpine, ikTargetSpine);
    if (ikHandDirSpine.lengthSq() > 1e-4) {
      ikHandDirSpine.normalize();
      ikHandQuat.setFromUnitVectors(Y_AXIS, ikHandDirSpine);
      ikInvLowerQuat.copy(ikLowerWorldQuat).invert();
      arm.hand.quaternion.copy(ikInvLowerQuat).multiply(ikHandQuat);
    }
  };

  let currentPose: WatchmakerActorPose = { ...ATELIER_PHASE_SPECS['loupe-inspect'].pose };
  let lastRenderedPhase: AtelierPhaseId = 'loupe-inspect';
  const tempColor = new THREE.Color();

  const update: LivingWatchmakerAssembly['update'] = ({
    phaseId,
    timeSec,
    dt,
    lumeNight,
    daylightSalon,
    explodeProgress,
    hideForCaseback,
    reducedMotion,
    movementPaused,
    frequencyHz,
  }) => {
    group.visible = !hideForCaseback;
    if (!group.visible) return;

    const spec = ATELIER_PHASE_SPECS[phaseId];

    // Update Witschi OLED CanvasTexture ONLY when phase changes (zero per-frame canvas cost!)
    if (phaseId !== lastRenderedPhase) {
      lastRenderedPhase = phaseId;
      renderWitschiScreenCanvas(witschiCanvas, phaseId);
      witschiTex.needsUpdate = true;
    }

    const safeDt = Math.max(0, Math.min(0.05, dt));
    const lerpAlpha = reducedMotion ? 1.0 : 1 - Math.exp(-6.2 * safeDt);
    interpolateWatchmakerPoseInto(currentPose, currentPose, spec.pose, lerpAlpha);

    const motionScale = reducedMotion || movementPaused ? 0 : 1;
    const breath = Math.sin(timeSec * 1.45) * 0.018 * motionScale;
    const subtleSway = Math.sin(timeSec * 0.72) * 0.014 * motionScale;

    // 1. Torso & Head Pose + Natural Breathing
    spinePivot.position.y = 0.18 + breath * 1.1;
    spinePivot.rotation.x = currentPose.torsoLeanX + breath * 0.65;
    spinePivot.rotation.y = currentPose.torsoYawY + subtleSway;

    neckPivot.rotation.x = currentPose.headPitchX + Math.sin(timeSec * 1.05) * 0.02 * motionScale;
    neckPivot.rotation.y = currentPose.headYawY + Math.cos(timeSec * 0.68) * 0.025 * motionScale;

    // Periodic calm natural eye blink every ~4.4s
    const blinkCycle = (timeSec % 4.4) / 4.4;
    const blinkScaleY =
      motionScale > 0 && blinkCycle > 0.945 && blinkCycle < 0.985
        ? Math.max(0.14, Math.abs(Math.cos(((blinkCycle - 0.945) / 0.04) * Math.PI)))
        : 1.0;
    leftEyeGroup.scale.y = blinkScaleY;
    rightEyeGroup.scale.y = blinkScaleY;

    // 2. Articulated Clip-On 10x Brass Ocular Loupe
    loupePivot.rotation.x = currentPose.loupeFlipRad;
    const loupeEngaged = Math.max(0, 1 - Math.abs(currentPose.loupeFlipRad) / 0.8);
    loupeGlintMat.opacity =
      loupeEngaged * (0.26 + 0.16 * Math.sin(timeSec * 3.2)) * (lumeNight ? 0.85 : 1.0);

    actorAnchor.updateMatrixWorld(true);
    spineWorldMatInv.copy(spinePivot.matrixWorld).invert();

    // 3. Right Arm & Hand IK + Micro-Screwdriver & Ruby-Tipped Tweezers Choreography
    //    Positioned cleanly in front of the watch bezel silhouette (z = +0.58) during Regulate Beat
    //    so BOTH gleaming tools and the ruby tips are 100% visible beside the tourbillon!
    const explodeShiftZ = explodeProgress * 0.55;
    const reach = currentPose.rightArmReach;
    const microOscX =
      phaseId === 'regulate-beat' ? Math.sin(timeSec * 5.2) * 0.055 * motionScale : 0;
    const microOscY =
      phaseId === 'regulate-beat' ? Math.cos(timeSec * 3.8) * 0.045 * motionScale : 0;
    const signOffLift =
      currentPose.sealHaloStrength * (0.62 + Math.sin(timeSec * 2.2) * 0.06 * motionScale);

    const wristX = 2.94 - reach * 0.54 + microOscX;
    const wristY = -1.76 + reach * 0.96 + signOffLift + microOscY;
    const wristZ = -1.32 + reach * 1.94 + explodeShiftZ * 0.35;
    rightTargetWorld.set(wristX, wristY, wristZ);

    const aimX = 1.96 - currentPose.rightHandHoverBias * 1.18 + microOscX * 0.4;
    const aimY = -1.58 + currentPose.rightHandHoverBias * 0.80 + signOffLift * 0.72;
    const aimZ = -0.35 + currentPose.rightHandHoverBias * 0.94 + explodeShiftZ * 0.3;
    rightAimWorld.set(aimX, aimY, aimZ);

    solveTwoBoneArm(rightArm, rightTargetWorld, rightAimWorld, rightPoleSpine);

    driverGroup.rotation.y =
      phaseId === 'regulate-beat' ? Math.sin(timeSec * 6.5) * 0.52 * motionScale : 0;
    tipSparkMat.opacity =
      phaseId === 'regulate-beat'
        ? 0.48 + 0.42 * (0.5 + 0.5 * Math.sin(timeSec * frequencyHz * Math.PI * 2))
        : 0;
    tipSparkRing.visible = tipSparkMat.opacity > 0.02;
    tipSparkRing.scale.setScalar(0.88 + 0.28 * Math.sin(timeSec * 5.4));

    // 4. Left Arm & Hand IK resting cleanly on the right-side Witschi brass rotary dial
    //    (keeps 100% of the glowing OLED timegrapher screen clear and readable!)
    const consoleEng = currentPose.leftArmConsole;
    const dialTweak =
      phaseId === 'regulate-beat' || phaseId === 'gauss-shield'
        ? Math.sin(timeSec * 2.8) * 0.035 * motionScale
        : 0;
    leftTargetWorld.set(
      5.56 - consoleEng * 0.06,
      -2.24 + (1 - consoleEng) * 0.16 + dialTweak * 0.4,
      -1.36 + consoleEng * 0.24,
    );
    leftAimWorld.set(5.42, -2.52, -0.78);
    solveTwoBoneArm(leftArm, leftTargetWorld, leftAimWorld, leftPoleSpine);

    witschiDialPivot.rotation.y = consoleEng * 0.9 + Math.sin(timeSec * 1.8) * 0.22 * consoleEng;

    // 5. Witschi Timing-Beat LED + Screen Accent Glow (synced to 4Hz escapement!)
    const beatPulse = 0.5 + 0.5 * Math.sin(timeSec * Math.max(2.5, frequencyHz) * Math.PI * 2);
    tempColor.set(spec.accentHex);
    beatLedMat.color.copy(tempColor);
    beatLedMat.emissive.copy(tempColor);
    beatLedMat.emissiveIntensity = 0.95 + beatPulse * 1.4;
    witschiGlowMat.color.copy(tempColor);
    witschiGlowMat.opacity = (lumeNight ? 0.28 : 0.15) + beatPulse * 0.07;
    witschiScreenMat.emissiveIntensity = lumeNight ? 1.38 : daylightSalon ? 1.05 : 1.2;

    // 6. Articulated Bench Lamp Warm Glow (ZERO PointLights!)
    const lampBaseBoost = lumeNight ? 0.65 : daylightSalon ? 0.72 : 1.0;
    const lampStrength = currentPose.benchLampIntensity * lampBaseBoost;
    lampBulbMat.emissiveIntensity = 1.15 * lampStrength;
    lampConeMat.opacity = Math.min(0.11, 0.048 * lampStrength);
    benchHaloMat.opacity = Math.min(0.26, 0.12 * lampStrength);
    benchHaloMat.color.setHex(
      phaseId === 'gauss-shield' ? 0x7dd3fc : phaseId === 'regulate-beat' ? 0x34d399 : 0xf4d38d,
    );

    // 7. Precision Timing-Beat Pulse Rings at Tourbillon Cage
    const beatAlpha = currentPose.beatRingStrength;
    beatRingOuterMat.opacity = beatAlpha * (0.28 + 0.46 * beatPulse);
    beatRingInnerMat.opacity = beatAlpha * (0.26 + 0.30 * (1 - beatPulse));
    beatRingOuter.visible = beatRingOuterMat.opacity > 0.015 && explodeProgress < 0.25;
    beatRingInner.visible = beatRingInnerMat.opacity > 0.015 && explodeProgress < 0.25;
    beatRingOuter.scale.setScalar(1.0 + beatPulse * 0.11);
    beatRingOuter.position.z = 0.34 - explodeProgress * 0.1;
    beatRingInner.position.z = 0.35 - explodeProgress * 0.1;

    // 8. Protective Sapphire Magnetic Field Rings (Gauss Shield Phase)
    const gaussAlpha = currentPose.gaussRingStrength;
    gaussRingMat.opacity = gaussAlpha * (0.40 + 0.24 * Math.sin(timeSec * 3.6));
    gaussShieldGroup.visible = gaussRingMat.opacity > 0.015;
    if (gaussShieldGroup.visible) {
      const expand = 0.92 + 0.12 * gaussAlpha + 0.03 * Math.sin(timeSec * 2.8);
      gaussShieldGroup.scale.setScalar(expand);
      for (let i = 0; i < gaussRings.length; i += 1) {
        const ring = gaussRings[i];
        const dir = i % 2 === 0 ? 1 : -1;
        ring.rotation.z = timeSec * (0.45 + i * 0.18) * dir * motionScale;
      }
    }

    // 9. Warm 18K Champagne Geneva Seal Verification Halo
    const sealAlpha = currentPose.sealHaloStrength;
    sealHaloMat.opacity = sealAlpha * (0.44 + 0.22 * Math.sin(timeSec * 2.4));
    sealHaloGroup.visible = sealHaloMat.opacity > 0.015;
    if (sealHaloGroup.visible) {
      sealHaloGroup.scale.setScalar(0.96 + 0.06 * sealAlpha + 0.02 * Math.sin(timeSec * 2.4));
      sealTicksInstanced.rotation.z = timeSec * 0.22 * motionScale;
    }

    skinMat.emissiveIntensity = lumeNight ? 0.16 : 0.06;
    atelierCoatMat.emissiveIntensity = lumeNight ? 0.12 : 0.04;
  };

  const dispose = () => {
    ownedTextures.forEach((tex) => tex.dispose());
    skinMat.dispose();
    cheekBlushMat.dispose();
    hairDarkMat.dispose();
    hairSilverMat.dispose();
    scleraMat.dispose();
    irisMat.dispose();
    pupilMat.dispose();
    catchlightMat.dispose();
    mouthMat.dispose();
    atelierCoatMat.dispose();
    coatTrimMat.dispose();
    navyWaistcoatMat.dispose();
    emeraldTieMat.dispose();
    satinBrassMat.dispose();
    chromeSteelMat.dispose();
    anodizedDarkMat.dispose();
    rubyTipMat.dispose();
    leatherChairMat.dispose();
    loupeLensMat.dispose();
    spectacleGlassMat.dispose();
    loupeGlintMat.dispose();
    tipSparkMat.dispose();
    witschiScreenMat.dispose();
    beatLedMat.dispose();
    witschiGlowMat.dispose();
    emeraldShadeMat.dispose();
    lampBulbMat.dispose();
    lampConeMat.dispose();
    benchHaloMat.dispose();
    beatRingOuterMat.dispose();
    beatRingInnerMat.dispose();
    gaussRingMat.dispose();
    sealHaloMat.dispose();
  };

  return {
    group,
    update,
    dispose,
  };
}
