import * as THREE from 'three';
import {
  createCotesDeGeneveGuillocheMaterial,
  createSapphireCrystalARMaterial,
  createSuperLumiNovaNightMaterial,
  mergeCompatibleGeometries,
  normalizePlanarBoxUVs,
  type CotesDeGeneveShaderHandle,
  type SapphireShaderHandle,
  type SuperLumiNovaShaderHandle,
} from './horologyShaders';
import {
  createCotesDeGeneveTexture,
  createForgedCarbonTexture,
  createLeatherGrainTexture,
} from './watchEnvironment';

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
  curveSegments = 24,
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
    curveSegments,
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
  steps = 52,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = minR + (maxR - minR) * t;
    const z = t > 0.88 ? (t - 0.88) * 0.14 : 0;
    pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, steps, tubeR, 5, false);
}

function createMainspringSpiralGeometry(
  turns = 6.2,
  minR = 0.1,
  maxR = 0.42,
  tubeR = 0.013,
  steps = 56,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = minR + (maxR - minR) * t;
    pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, steps, tubeR, 5, false);
}

function createSapphireDomeGeometry(
  radius: number,
  domeHeight: number,
  radialSegs = 32,
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const segs = 12;
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const r = t * radius;
    const y = Math.cos(t * Math.PI * 0.5) * domeHeight;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.rotateX(Math.PI / 2);
  return normalizePlanarBoxUVs(geo, 0.5);
}

export function countGeometryTris(geo: THREE.BufferGeometry): number {
  const idx = geo.getIndex();
  if (idx) return Math.floor(idx.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

export interface TourbillonWatchRig {
  watchRoot: THREE.Group;
  layer0Case: THREE.Group;
  layer1GearTrain: THREE.Group;
  layer2Tourbillon: THREE.Group;
  layer3SkeletonDial: THREE.Group;
  layer4Hands: THREE.Group;
  layer5Bezel: THREE.Group;
  layer6Sapphire: THREE.Group;
  guideRingsInstanced: THREE.InstancedMesh;
  guideRingMat: THREE.MeshBasicMaterial;
  crownGroup: THREE.Group;
  crownHitMesh: THREE.Mesh;
  crownHaloMat: THREE.MeshBasicMaterial;
  pusherHitMeshes: THREE.Mesh[];
  pusherHaloMats: Record<'pusher-top' | 'pusher-bottom', THREE.MeshBasicMaterial>;
  topPusherPiston: THREE.Group;
  bottomPusherPiston: THREE.Group;
  casebackMat: THREE.MeshStandardMaterial;
  casebackRingMesh: THREE.Mesh;
  rearCrystal: THREE.Mesh;
  strapPadsInstanced: THREE.InstancedMesh;
  strapStitchesInstanced: THREE.InstancedMesh;
  braceletMidLinksInstanced: THREE.InstancedMesh;
  claspMesh: THREE.Mesh;
  barrelMesh: THREE.Mesh;
  mainspringCoilMesh: THREE.Mesh;
  mainspringCoilMat: THREE.MeshStandardMaterial;
  centerWheelMesh: THREE.Mesh;
  thirdWheelMesh: THREE.Mesh;
  fourthWheelMesh: THREE.Mesh;
  columnWheelGroup: THREE.Group;
  bridgeScrewsInstanced: THREE.InstancedMesh;
  tourbillonAnchor: THREE.Group;
  tourbillonCageGroup: THREE.Group;
  balanceWheelGroup: THREE.Group;
  hairspringMesh: THREE.Mesh;
  nivaroxHairspringMat: THREE.MeshStandardMaterial;
  siliconHairspringMat: THREE.MeshStandardMaterial;
  tourbMagneticAuraMat: THREE.MeshBasicMaterial;
  tourbMagneticAuraRing: THREE.Mesh;
  escapeWheelMesh: THREE.Mesh;
  perpetualDiscGroup: THREE.Group;
  hourHandPivot: THREE.Group;
  minuteHandPivot: THREE.Group;
  chronoSecondsPivot: THREE.Group;
  rattrapanteHandPivot: THREE.Group;
  powerReserveNeedlePivot: THREE.Group;
  chronoMinutesPivot: THREE.Group;
  caseMetalMat: THREE.MeshStandardMaterial;
  bezelMetalMat: THREE.MeshStandardMaterial;
  titaniumScrewMat: THREE.MeshStandardMaterial;
  bluedScrewMat: THREE.MeshStandardMaterial;
  plateMat: THREE.MeshStandardMaterial;
  rubyJewelMat: THREE.MeshStandardMaterial;
  dialAccentMat: THREE.MeshStandardMaterial;
  strapMainMat: THREE.MeshStandardMaterial;
  strapStitchMat: THREE.MeshStandardMaterial;
  genevaTex: THREE.CanvasTexture;
  forgedCarbonTex: THREE.CanvasTexture;
  leatherBumpTex: THREE.CanvasTexture;
  cotesShader: CotesDeGeneveShaderHandle;
  sapphireShader: SapphireShaderHandle;
  lumeShader: SuperLumiNovaShaderHandle;
  dummy: THREE.Object3D;
}

export function buildTourbillonWatchRig(
  scene: THREE.Scene,
  isSoftware: boolean,
): TourbillonWatchRig {
  const genevaTex = createCotesDeGeneveTexture(isSoftware);
  const forgedCarbonTex = createForgedCarbonTexture(isSoftware);
  const leatherBumpTex = createLeatherGrainTexture(isSoftware);

  const cotesShader = createCotesDeGeneveGuillocheMaterial();
  const sapphireShader = createSapphireCrystalARMaterial();
  const lumeShader = createSuperLumiNovaNightMaterial();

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
  const ringSegs = isSoftware ? 32 : 48;

  const guideRingGeo = new THREE.RingGeometry(1.76, 1.785, ringSegs);
  const guideRingsInstanced = new THREE.InstancedMesh(guideRingGeo, guideRingMat, 4);
  guideRingsInstanced.userData.isTransparentOverlay = true;
  watchRoot.add(guideRingsInstanced);

  const caseCurveSegs = isSoftware ? 18 : 26;
  const caseBodyGeo = createOctagonalRingGeometry(2.04, 1.56, 0.44, 0.06, caseCurveSegs);
  caseBodyGeo.translate(0, 0, -0.05);

  const caseLiner = new THREE.Mesh(
    new THREE.CylinderGeometry(1.57, 1.57, 0.48, isSoftware ? 28 : 40, 1, true),
    plateMat,
  );
  caseLiner.rotation.x = Math.PI / 2;
  caseLiner.position.z = -0.04;
  caseLiner.userData.isHero = true;
  layer0Case.add(caseLiner);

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
    m4.compose(
      new THREE.Vector3(lx, ly, -0.12),
      new THREE.Quaternion().setFromEuler(euler),
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(m4);
    return g;
  });
  baseLugGeo.dispose();
  const mergedLugsGeo = mergeCompatibleGeometries(lugGeos);

  const crownGroup = new THREE.Group();
  crownGroup.position.set(2.12, 0, -0.02);
  layer0Case.add(crownGroup);

  const crownTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.24, 16),
    titaniumScrewMat,
  );
  crownTube.rotation.z = Math.PI / 2;
  crownGroup.add(crownTube);

  const crownBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.27, 0.24, 18),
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
    new THREE.CylinderGeometry(0.11, 0.13, 0.04, 16),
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
    new THREE.TorusGeometry(0.36, 0.016, 8, 24),
    crownHaloMat,
  );
  crownHalo.rotation.y = Math.PI / 2;
  crownHalo.position.x = 0.16;
  crownHalo.userData.isTransparentOverlay = true;
  crownGroup.add(crownHalo);

  const crownHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 8, 8),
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
      new THREE.CylinderGeometry(0.11, 0.125, 0.18, 14),
      titaniumScrewMat,
    );
    collar.rotation.z = Math.PI / 2;
    collar.position.set(1.96, 0, -0.02);
    holder.add(collar);

    const piston = new THREE.Group();
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.13, 0.16, 14),
      caseMetalMat,
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.set(2.14, 0, -0.02);
    piston.add(cap);

    const accentBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.149, 0.149, 0.032, 14),
      angleRad > 0 ? rubyJewelMat : bluedScrewMat,
    );
    accentBand.rotation.z = Math.PI / 2;
    accentBand.position.set(2.12, 0, -0.02);
    piston.add(accentBand);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.215, 0.014, 8, 20),
      pusherHaloMats[interactiveId],
    );
    halo.rotation.y = Math.PI / 2;
    halo.position.set(2.17, 0, -0.02);
    halo.userData.isTransparentOverlay = true;
    piston.add(halo);

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 8, 8),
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

  const casebackMat = new THREE.MeshStandardMaterial({
    transparent: true,
    alphaTest: 0.08,
    metalness: 0.78,
    roughness: 0.28,
    side: THREE.DoubleSide,
  });
  const casebackRingMesh = new THREE.Mesh(new THREE.CircleGeometry(1.94, ringSegs), casebackMat);
  casebackRingMesh.position.z = -0.31;
  casebackRingMesh.rotation.y = Math.PI;
  layer0Case.add(casebackRingMesh);

  const rearCrystal = new THREE.Mesh(
    new THREE.CircleGeometry(1.26, isSoftware ? 28 : 40),
    sapphireShader.material,
  );
  rearCrystal.position.z = -0.3;
  rearCrystal.rotation.y = Math.PI;
  rearCrystal.userData.isTransparentOverlay = true;
  layer0Case.add(rearCrystal);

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
      const psi = 0.94 + t * 1.88;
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

  const claspMesh = new THREE.Mesh(
    normalizePlanarBoxUVs(new THREE.BoxGeometry(1.52, 0.56, 0.15), 0.6),
    caseMetalMat,
  );
  claspMesh.position.set(0, 0, -2.14);
  layer0Case.add(claspMesh);

  // LAYER 1: MAINPLATE, BRIDGES & GEAR TRAIN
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
    curveSegments: isSoftware ? 20 : 28,
  });
  mainplateGeo.translate(0, 0, -0.15);
  const barrelDrumGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.032, isSoftware ? 20 : 28);
  barrelDrumGeo.rotateX(Math.PI / 2);
  barrelDrumGeo.translate(0, 0.72, -0.105);
  const mainplateMesh = new THREE.Mesh(
    mergeCompatibleGeometries([mainplateGeo, barrelDrumGeo], 0.6),
    plateMat,
  );
  mainplateMesh.userData.isHero = true;
  layer1GearTrain.add(mainplateMesh);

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
    createMainspringSpiralGeometry(6.2, 0.095, 0.41, 0.0135, isSoftware ? 40 : 56),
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

  const columnWheelGroup = new THREE.Group();
  columnWheelGroup.position.set(0.84, -0.48, 0.01);
  const cwBase = new THREE.Mesh(
    createGearGeometry(16, 0.21, 0.16, 0.06, 0.035, 0),
    bluedScrewMat,
  );
  columnWheelGroup.add(cwBase);
  const cwPillarGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.08, 8);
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

  const chatonSpecs: Array<[number, number, number, number]> = [
    [0, 0.72, 0.035, 0.072],
    [0.68, 0.18, 0.025, 0.062],
    [-0.68, 0.14, 0.025, 0.062],
    [-0.96, -0.45, 0.03, 0.052],
    [0.96, -0.45, 0.03, 0.052],
    [-0.52, 0.78, 0.035, 0.048],
    [0.52, 0.78, 0.035, 0.048],
  ];
  const unitChatonGeo = new THREE.TorusGeometry(1.18, 0.28, 6, 14);
  const unitRubyGeo = new THREE.CylinderGeometry(1.0, 0.85, 0.7, 12);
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

  const screwCoords: Array<[number, number, number]> = [
    [-1.08, 0.42, 0.04],
    [1.08, 0.42, 0.04],
    [-0.78, 0.94, 0.04],
    [0.78, 0.94, 0.04],
    [-1.12, -0.68, 0.035],
    [1.12, -0.68, 0.035],
  ];
  const microScrewGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.03, 12);
  microScrewGeo.rotateX(Math.PI / 2);
  const bridgeScrewsInstanced = new THREE.InstancedMesh(
    microScrewGeo,
    bluedScrewMat,
    screwCoords.length,
  );
  screwCoords.forEach(([sx, sy, sz], idx) => {
    dummy.position.set(sx, sy, sz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    bridgeScrewsInstanced.setMatrixAt(idx, dummy.matrix);
  });
  bridgeScrewsInstanced.instanceMatrix.needsUpdate = true;
  layer1GearTrain.add(bridgeScrewsInstanced);

  // LAYER 2: 60-SECOND FLYING TOURBILLON CAGE
  const tourbillonAnchor = new THREE.Group();
  tourbillonAnchor.position.set(0, -0.78, 0.04);
  layer2Tourbillon.add(tourbillonAnchor);

  const tourbFrameRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.042, 10, isSoftware ? 28 : 40),
    dialAccentMat,
  );
  tourbFrameRing.userData.isHero = true;
  tourbillonAnchor.add(tourbFrameRing);

  const tourbillonCageGroup = new THREE.Group();
  tourbillonAnchor.add(tourbillonCageGroup);

  const rhodiumCageGeos: THREE.BufferGeometry[] = [];
  const brassCageGeos: THREE.BufferGeometry[] = [];

  const cageSegs = isSoftware ? 24 : 36;
  const uRim = new THREE.TorusGeometry(0.46, 0.026, 8, cageSegs);
  uRim.translate(0, 0, 0.075);
  const lRim = new THREE.TorusGeometry(0.46, 0.026, 8, cageSegs);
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

    const pillar = new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8);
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

  const cagePointer = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 4), bluedScrewMat);
  cagePointer.position.set(0, 0.49, 0.095);
  tourbillonCageGroup.add(cagePointer);

  const cageLumeDot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), lumeShader.material);
  cageLumeDot.position.set(0, 0.51, 0.105);
  tourbillonCageGroup.add(cageLumeDot);

  const cageRuby = new THREE.Mesh(
    new THREE.CylinderGeometry(0.092, 0.078, 0.048, 14),
    rubyJewelMat,
  );
  cageRuby.rotation.x = Math.PI / 2;
  cageRuby.position.z = 0.096;
  tourbillonCageGroup.add(cageRuby);

  const balanceWheelGroup = new THREE.Group();
  balanceWheelGroup.position.z = 0.015;
  tourbillonCageGroup.add(balanceWheelGroup);

  const bRim = new THREE.TorusGeometry(0.36, 0.028, 8, cageSegs);
  const bBar = new THREE.BoxGeometry(0.7, 0.035, 0.02);
  const mergedBalanceGeo = mergeCompatibleGeometries([bRim, bBar]);
  bRim.dispose();
  bBar.dispose();
  const balanceWheelMesh = new THREE.Mesh(mergedBalanceGeo, brassGearMat);
  balanceWheelMesh.userData.isHero = true;
  balanceWheelGroup.add(balanceWheelMesh);

  const weightGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.045, 8);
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
    createBreguetHairspringGeometry(4.5, 0.055, 0.25, 0.0085, isSoftware ? 38 : 52),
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
    new THREE.TorusGeometry(0.62, 0.026, 8, 28),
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

  // LAYER 3: SKELETON DIAL, BATON INDICES & SUPERLUMINOVA GLSL
  const chapterRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.52, 0.065, 10, ringSegs),
    plateMat,
  );
  chapterRing.position.z = 0.12;
  chapterRing.userData.isHero = true;
  layer3SkeletonDial.add(chapterRing);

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

  const batonBaseGeo = new THREE.BoxGeometry(1, 1, 0.045);
  const lumeBaseGeo = new THREE.BoxGeometry(1, 1, 0.022);
  const batonSpecs: Array<{
    x: number;
    y: number;
    rotZ: number;
    bw: number;
    bh: number;
    lw: number;
    lh: number;
  }> = [];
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
  const batonLumesInstanced = new THREE.InstancedMesh(
    lumeBaseGeo,
    lumeShader.material,
    batonSpecs.length,
  );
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

  const prRingGeo = new THREE.TorusGeometry(0.32, 0.024, 8, 28);
  prRingGeo.translate(-0.84, 0.04, 0.13);
  const chRingGeo = new THREE.TorusGeometry(0.32, 0.024, 8, 28);
  chRingGeo.translate(0.84, 0.04, 0.13);
  const mergedSubRingsGeo = mergeCompatibleGeometries([prRingGeo, chRingGeo]);
  prRingGeo.dispose();
  chRingGeo.dispose();
  const subRingsMesh = new THREE.Mesh(mergedSubRingsGeo, dialAccentMat);
  subRingsMesh.userData.isHero = true;
  layer3SkeletonDial.add(subRingsMesh);

  const prLowArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.018, 6, 14, Math.PI * 0.45),
    rubyJewelMat,
  );
  prLowArc.position.set(-0.84, 0.04, 0.138);
  prLowArc.rotation.z = -Math.PI * 0.85;
  layer3SkeletonDial.add(prLowArc);

  const perpetualDiscGroup = new THREE.Group();
  perpetualDiscGroup.position.set(0, 0.68, 0.125);
  const moonBackdrop = new THREE.Mesh(new THREE.CircleGeometry(0.28, 24), bluedScrewMat);
  const moonGold = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16), brassGearMat);
  moonGold.position.set(0.07, 0.05, 0.008);
  const moonRing = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.02, 8, 24), dialAccentMat);
  perpetualDiscGroup.add(moonBackdrop, moonGold, moonRing);
  layer3SkeletonDial.add(perpetualDiscGroup);

  // LAYER 4: HANDS & CHRONO SWEEP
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
  const cTail = new THREE.TorusGeometry(0.075, 0.018, 8, 16);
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
  const rattShaft = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.54, 0.014), bluedScrewMat);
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
    new THREE.CylinderGeometry(0.095, 0.11, 0.11, 16),
    dialAccentMat,
  );
  centerCap.rotation.x = Math.PI / 2;
  centerCap.position.z = 0.27;
  centerCap.userData.isHero = true;
  layer4Hands.add(centerCap);

  // LAYER 5: BEZEL + SCREWS
  const bezelGeo = createOctagonalRingGeometry(1.98, 1.54, 0.18, 0.045, caseCurveSegs);
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMetalMat);
  bezelMesh.position.z = 0.24;
  bezelMesh.castShadow = true;
  bezelMesh.userData.isHero = true;
  layer5Bezel.add(bezelMesh);

  const bezelScrewGeo = new THREE.CylinderGeometry(0.092, 0.092, 0.04, 14);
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

  // LAYER 6: DOMED SAPPHIRE CRYSTAL
  const sapphireDome = new THREE.Mesh(
    createSapphireDomeGeometry(1.62, 0.22, isSoftware ? 24 : 32),
    sapphireShader.material,
  );
  sapphireDome.position.z = 0.34;
  sapphireDome.userData.isTransparentOverlay = true;
  layer6Sapphire.add(sapphireDome);

  return {
    watchRoot,
    layer0Case,
    layer1GearTrain,
    layer2Tourbillon,
    layer3SkeletonDial,
    layer4Hands,
    layer5Bezel,
    layer6Sapphire,
    guideRingsInstanced,
    guideRingMat,
    crownGroup,
    crownHitMesh,
    crownHaloMat,
    pusherHitMeshes,
    pusherHaloMats,
    topPusherPiston,
    bottomPusherPiston,
    casebackMat,
    casebackRingMesh,
    rearCrystal,
    strapPadsInstanced,
    strapStitchesInstanced,
    braceletMidLinksInstanced,
    claspMesh,
    barrelMesh,
    mainspringCoilMesh,
    mainspringCoilMat,
    centerWheelMesh,
    thirdWheelMesh,
    fourthWheelMesh,
    columnWheelGroup,
    bridgeScrewsInstanced,
    tourbillonAnchor,
    tourbillonCageGroup,
    balanceWheelGroup,
    hairspringMesh,
    nivaroxHairspringMat,
    siliconHairspringMat,
    tourbMagneticAuraMat,
    tourbMagneticAuraRing,
    escapeWheelMesh,
    perpetualDiscGroup,
    hourHandPivot,
    minuteHandPivot,
    chronoSecondsPivot,
    rattrapanteHandPivot,
    powerReserveNeedlePivot,
    chronoMinutesPivot,
    caseMetalMat,
    bezelMetalMat,
    titaniumScrewMat,
    bluedScrewMat,
    plateMat,
    rubyJewelMat,
    dialAccentMat,
    strapMainMat,
    strapStitchMat,
    genevaTex,
    forgedCarbonTex,
    leatherBumpTex,
    cotesShader,
    sapphireShader,
    lumeShader,
    dummy,
  };
}
