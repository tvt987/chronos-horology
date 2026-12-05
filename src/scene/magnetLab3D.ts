import * as THREE from 'three';
import {
  createMagneticFieldFluxMaterial,
  mergeCompatibleGeometries,
  normalizePlanarBoxUVs,
} from './horologyShaders';

export interface HorseshoeMagnetAssembly {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  updateVisuals: (params: {
    active: boolean;
    distanceCm: number;
    fluxGauss: number;
    isMagnetized: boolean;
    timeSec: number;
    dt: number;
    hovered: boolean;
  }) => void;
  dispose: () => void;
}

function createPoleLabelTexture(label: 'N' | 'S', accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#dce4ee';
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 128; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
    }

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 112, 112);

    ctx.fillStyle = accentHex;
    ctx.font = '700 72px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 64, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHorseshoeBodyGeometry(): THREE.BufferGeometry {
  const outerR = 0.86;
  const innerR = 0.44;
  const archCenterX = -0.56;
  const armEndX = 0.34;

  const shape = new THREE.Shape();
  shape.moveTo(armEndX, outerR);
  shape.lineTo(archCenterX, outerR);
  shape.absarc(archCenterX, 0, outerR, Math.PI / 2, (Math.PI * 3) / 2, false);
  shape.lineTo(armEndX, -outerR);
  shape.lineTo(armEndX, -innerR);
  shape.lineTo(archCenterX, -innerR);
  shape.absarc(archCenterX, 0, innerR, -Math.PI / 2, Math.PI / 2, true);
  shape.lineTo(armEndX, innerR);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geo.translate(0, 0, -0.21);
  return normalizePlanarBoxUVs(geo, 0.5);
}

export function createHorseshoeMagnetAssembly(): HorseshoeMagnetAssembly {
  const group = new THREE.Group();
  group.visible = false;
  group.position.set(-4.2, -0.66, 0.14);
  group.rotation.y = 0.16;

  const crimsonEnamelMat = new THREE.MeshStandardMaterial({
    color: 0xc81e32,
    emissive: 0x3b0712,
    emissiveIntensity: 0.24,
    metalness: 0.42,
    roughness: 0.22,
  });

  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3ee,
    metalness: 0.94,
    roughness: 0.18,
  });

  const satinBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd9b366,
    metalness: 0.9,
    roughness: 0.24,
  });

  const collarDarkMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    metalness: 0.82,
    roughness: 0.35,
  });

  const northTex = createPoleLabelTexture('N', '#c81e32');
  const southTex = createPoleLabelTexture('S', '#0284c7');

  const northFaceMat = new THREE.MeshStandardMaterial({
    map: northTex,
    metalness: 0.55,
    roughness: 0.28,
  });
  const southFaceMat = new THREE.MeshStandardMaterial({
    map: southTex,
    metalness: 0.55,
    roughness: 0.28,
  });

  const bodyMesh = new THREE.Mesh(createHorseshoeBodyGeometry(), crimsonEnamelMat);
  bodyMesh.castShadow = true;
  group.add(bodyMesh);

  // Mechanical Grounding: Brass Micrometer Post & Carriage Base seated flush on Bench (`y = -2.11` local -> `-2.77` world)
  const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.42, 18);
  postGeo.translate(-0.62, -1.32, 0);
  const shoeGeo = new THREE.BoxGeometry(0.95, 0.16, 0.68);
  shoeGeo.translate(-0.62, -2.03, 0);
  const mergedStandGeo = normalizePlanarBoxUVs(mergeCompatibleGeometries([postGeo, shoeGeo]), 0.5);
  postGeo.dispose();
  shoeGeo.dispose();
  const standMesh = new THREE.Mesh(mergedStandGeo, satinBrassMat);
  standMesh.castShadow = true;
  standMesh.receiveShadow = true;
  group.add(standMesh);

  const armCenterY = 0.65;
  const tipGeo = normalizePlanarBoxUVs(new THREE.BoxGeometry(0.54, 0.425, 0.45), 0.5);
  const tipsInstanced = new THREE.InstancedMesh(tipGeo, brushedSteelMat, 2);
  tipsInstanced.castShadow = true;
  const dummy = new THREE.Object3D();
  [armCenterY, -armCenterY].forEach((py, idx) => {
    dummy.position.set(0.62, py, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    tipsInstanced.setMatrixAt(idx, dummy.matrix);
  });
  tipsInstanced.instanceMatrix.needsUpdate = true;
  group.add(tipsInstanced);

  const collarGeo = new THREE.BoxGeometry(0.055, 0.45, 0.48);
  const collarsInstanced = new THREE.InstancedMesh(collarGeo, collarDarkMat, 2);
  [armCenterY, -armCenterY].forEach((py, idx) => {
    dummy.position.set(0.36, py, 0);
    dummy.updateMatrix();
    collarsInstanced.setMatrixAt(idx, dummy.matrix);
  });
  collarsInstanced.instanceMatrix.needsUpdate = true;
  group.add(collarsInstanced);

  const badgeGeo = new THREE.PlaneGeometry(0.32, 0.32);
  const northBadgeFront = new THREE.Mesh(badgeGeo, northFaceMat);
  northBadgeFront.position.set(0.63, armCenterY, 0.232);
  const southBadgeFront = new THREE.Mesh(badgeGeo, southFaceMat);
  southBadgeFront.position.set(0.63, -armCenterY, 0.232);
  group.add(northBadgeFront, southBadgeFront);

  const dragHaloMat = new THREE.MeshBasicMaterial({
    color: 0xd8b263,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
  });
  const dragHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.01, 32, 1, Math.PI * 0.55, Math.PI * 0.9),
    dragHaloMat,
  );
  dragHalo.position.set(-0.56, 0, 0.26);
  group.add(dragHalo);

  // Merged 7-arc MagneticFieldFluxGLSL Dipole Field (1 draw call!)
  const fluxGroup = new THREE.Group();
  group.add(fluxGroup);

  const fluxShader = createMagneticFieldFluxMaterial(1.0);
  const arcSpecs: Array<{ reachX: number; spreadY: number; zBow: number; radius: number }> = [
    { reachX: 0.85, spreadY: 0.56, zBow: 0.42, radius: 0.022 },
    { reachX: 1.48, spreadY: 0.78, zBow: 0.52, radius: 0.026 },
    { reachX: 1.55, spreadY: 0.86, zBow: 0.16, radius: 0.02 },
    { reachX: 2.25, spreadY: 1.05, zBow: 0.62, radius: 0.028 },
    { reachX: 2.35, spreadY: 1.12, zBow: 0.28, radius: 0.022 },
    { reachX: 3.05, spreadY: 1.28, zBow: 0.56, radius: 0.026 },
    { reachX: 3.55, spreadY: 1.42, zBow: 0.44, radius: 0.022 },
  ];

  const fluxCurves: THREE.CubicBezierCurve3[] = [];
  const tubeGeos: THREE.BufferGeometry[] = [];
  arcSpecs.forEach((spec) => {
    const start = new THREE.Vector3(0.89, armCenterY * 0.92, 0.16);
    const ctrl1 = new THREE.Vector3(0.89 + spec.reachX, spec.spreadY, spec.zBow);
    const ctrl2 = new THREE.Vector3(0.89 + spec.reachX, -spec.spreadY, spec.zBow);
    const end = new THREE.Vector3(0.89, -armCenterY * 0.92, 0.16);
    const curve = new THREE.CubicBezierCurve3(start, ctrl1, ctrl2, end);
    fluxCurves.push(curve);
    tubeGeos.push(new THREE.TubeGeometry(curve, 36, spec.radius, 6, false));
  });

  const mergedFluxGeo = mergeCompatibleGeometries(tubeGeos);
  tubeGeos.forEach((g) => g.dispose());
  const mergedFluxMesh = new THREE.Mesh(mergedFluxGeo, fluxShader.material);
  fluxGroup.add(mergedFluxMesh);

  // Instanced Flux Photon Beads (1 draw call!)
  const photonCoreMat = new THREE.MeshBasicMaterial({
    color: 0xe0fcff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const photonSpecs: Array<{ curveIdx: number; phaseOffset: number }> = [];
  for (let c = 0; c < fluxCurves.length; c += 1) {
    const perCurve = 4;
    for (let k = 0; k < perCurve; k += 1) {
      photonSpecs.push({ curveIdx: c, phaseOffset: k / perCurve + c * 0.13 });
    }
  }
  const photonGeo = new THREE.SphereGeometry(0.05, 8, 8);
  const photonsInstanced = new THREE.InstancedMesh(photonGeo, photonCoreMat, photonSpecs.length);
  fluxGroup.add(photonsInstanced);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.25, 0.95),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.set(-0.22, -0.1, 0);
  hitMesh.userData.interactiveId = 'magnet';
  group.add(hitMesh);

  let smoothX = -4.2;
  let smoothScale = 0.01;
  const tmpPt = new THREE.Vector3();

  const updateVisuals: HorseshoeMagnetAssembly['updateVisuals'] = ({
    active,
    distanceCm,
    fluxGauss,
    isMagnetized,
    timeSec,
    dt,
    hovered,
  }) => {
    const targetScale = active ? 1.0 : 0.01;
    smoothScale += (targetScale - smoothScale) * Math.min(1, dt * 8.5);
    group.visible = smoothScale > 0.03;
    if (!group.visible) return;
    group.scale.setScalar(smoothScale);

    const distNorm = Math.max(0, Math.min(1, (distanceCm - 0.5) / 14.5));
    const targetX = -3.02 - distNorm * 2.43;
    smoothX += (targetX - smoothX) * Math.min(1, dt * 10);
    group.position.x = smoothX;
    group.position.y = -0.66;

    const fluxIntensity = Math.min(1, Math.pow(fluxGauss / 15000, 0.3));
    fluxShader.update({
      timeSec,
      fluxGauss,
      isMagnetized,
      opacityScale: 0.72 + fluxIntensity * 0.28,
    });
    photonCoreMat.opacity = 0.45 + fluxIntensity * 0.55;

    if (isMagnetized && fluxGauss > 2500) {
      crimsonEnamelMat.emissiveIntensity = 0.35 + 0.2 * Math.sin(timeSec * 9);
    } else {
      crimsonEnamelMat.emissiveIntensity = hovered ? 0.42 : 0.22;
    }

    const reachScale = 0.88 + (1 - distNorm) * 0.26;
    fluxGroup.scale.set(reachScale, 1, 1);

    const flowSpeed = 0.45 + fluxIntensity * 1.15;
    for (let i = 0; i < photonSpecs.length; i += 1) {
      const p = photonSpecs[i];
      const u = (timeSec * flowSpeed + p.phaseOffset) % 1;
      fluxCurves[p.curveIdx].getPoint(u, tmpPt);
      const pulseSize = (0.65 + 0.55 * Math.sin(u * Math.PI)) * (0.75 + fluxIntensity * 0.5);
      dummy.position.copy(tmpPt);
      dummy.scale.setScalar(pulseSize);
      dummy.updateMatrix();
      photonsInstanced.setMatrixAt(i, dummy.matrix);
    }
    photonsInstanced.instanceMatrix.needsUpdate = true;

    dragHaloMat.opacity = hovered ? 0.88 : 0.26 + 0.12 * Math.sin(timeSec * 3.5);
  };

  const dispose = () => {
    northTex.dispose();
    southTex.dispose();
    fluxShader.material.dispose();
  };

  return {
    group,
    hitMesh,
    updateVisuals,
    dispose,
  };
}
