import * as THREE from 'three';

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

/**
 * Generates crisp metallic pole markings ("N" / "S" & "15,000 G") as CanvasTexture.
 */
function createPoleLabelTexture(label: 'N' | 'S', accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#dce4ee';
    ctx.fillRect(0, 0, 128, 128);

    // Subtle brushed steel horizontal lines
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 128; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
    }

    // Precision border frame
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 112, 112);

    // Bold serif/mono pole letter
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

/**
 * Creates a smooth chamfered 3D U-shaped Neodymium horseshoe magnet body facing +X.
 */
function createHorseshoeBodyGeometry(): THREE.ExtrudeGeometry {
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
    bevelSegments: 4,
    curveSegments: 36,
  });
  geo.translate(0, 0, -0.21);
  return geo;
}

/**
 * Builds a sculpted 3D Red/Silver Horseshoe Neodymium Magnet with animated glowing cyan
 * magnetic dipole flux field arcs and streaming flux photons.
 */
export function createHorseshoeMagnetAssembly(): HorseshoeMagnetAssembly {
  const group = new THREE.Group();
  group.visible = false;
  // Positioned on the -X flank aimed directly toward the 6 o'clock Flying Tourbillon
  group.position.set(-4.2, -0.66, 0.14);
  group.rotation.y = 0.2;
  group.rotation.z = -0.06;

  // Materials
  const crimsonEnamelMat = new THREE.MeshPhysicalMaterial({
    color: 0xc81e32,
    emissive: 0x3b0712,
    emissiveIntensity: 0.25,
    metalness: 0.38,
    roughness: 0.22,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.4,
  });

  const brushedSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbe3ee,
    metalness: 0.95,
    roughness: 0.17,
    clearcoat: 0.4,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.5,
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

  // 1. Sculpted Crimson Horseshoe Body
  const bodyMesh = new THREE.Mesh(createHorseshoeBodyGeometry(), crimsonEnamelMat);
  group.add(bodyMesh);

  // 2. Machined Silver-Steel North (+Y) & South (-Y) Pole Tips
  const armCenterY = 0.65;
  const tipGeo = new THREE.BoxGeometry(0.54, 0.425, 0.45);
  const collarGeo = new THREE.BoxGeometry(0.055, 0.45, 0.48);
  const badgeGeo = new THREE.PlaneGeometry(0.32, 0.32);

  // North Pole (+Y)
  const northTip = new THREE.Mesh(tipGeo, brushedSteelMat);
  northTip.position.set(0.62, armCenterY, 0);
  const northCollar = new THREE.Mesh(collarGeo, collarDarkMat);
  northCollar.position.set(0.36, armCenterY, 0);
  const northBadgeFront = new THREE.Mesh(badgeGeo, northFaceMat);
  northBadgeFront.position.set(0.63, armCenterY, 0.232);
  group.add(northTip, northCollar, northBadgeFront);

  // South Pole (-Y)
  const southTip = new THREE.Mesh(tipGeo, brushedSteelMat);
  southTip.position.set(0.62, -armCenterY, 0);
  const southCollar = new THREE.Mesh(collarGeo, collarDarkMat);
  southCollar.position.set(0.36, -armCenterY, 0);
  const southBadgeFront = new THREE.Mesh(badgeGeo, southFaceMat);
  southBadgeFront.position.set(0.63, -armCenterY, 0.232);
  group.add(southTip, southCollar, southBadgeFront);

  // Subtle brass drag-handle halo ring around arch when hovered
  const dragHaloMat = new THREE.MeshBasicMaterial({
    color: 0xd8b263,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
  });
  const dragHalo = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.01, 48, 1, Math.PI * 0.55, Math.PI * 0.9), dragHaloMat);
  dragHalo.position.set(-0.56, 0, 0.26);
  group.add(dragHalo);

  // 3. Animated Glowing Cyan Magnetic Flux Field Arcs (7 nested 3D dipole loops!)
  const fluxGroup = new THREE.Group();
  group.add(fluxGroup);

  const fluxLineMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const fluxCoreMat = new THREE.MeshBasicMaterial({
    color: 0xe0fcff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 7 dramatic 3D dipole flux loops arching forward (+Z) so they visibly blaze across the 6H tourbillon!
  const arcSpecs: Array<{ reachX: number; spreadY: number; zBow: number; radius: number }> = [
    { reachX: 0.85, spreadY: 0.56, zBow: 0.42, radius: 0.02 },
    { reachX: 1.48, spreadY: 0.78, zBow: 0.52, radius: 0.025 },
    { reachX: 1.55, spreadY: 0.86, zBow: 0.16, radius: 0.018 },
    { reachX: 2.25, spreadY: 1.05, zBow: 0.62, radius: 0.028 },
    { reachX: 2.35, spreadY: 1.12, zBow: 0.28, radius: 0.022 },
    { reachX: 3.05, spreadY: 1.28, zBow: 0.56, radius: 0.026 },
    { reachX: 3.55, spreadY: 1.42, zBow: 0.44, radius: 0.021 },
  ];

  const fluxCurves: THREE.CubicBezierCurve3[] = [];
  arcSpecs.forEach((spec) => {
    const start = new THREE.Vector3(0.89, armCenterY * 0.92, 0.16);
    const ctrl1 = new THREE.Vector3(0.89 + spec.reachX, spec.spreadY, spec.zBow);
    const ctrl2 = new THREE.Vector3(0.89 + spec.reachX, -spec.spreadY, spec.zBow);
    const end = new THREE.Vector3(0.89, -armCenterY * 0.92, 0.16);
    const curve = new THREE.CubicBezierCurve3(start, ctrl1, ctrl2, end);
    fluxCurves.push(curve);

    const tubeGeo = new THREE.TubeGeometry(curve, 48, spec.radius, 8, false);
    const tubeMesh = new THREE.Mesh(tubeGeo, fluxLineMat);
    fluxGroup.add(tubeMesh);
  });

  // 4. Streaming Glowing Cyan Flux Photon Beads riding along the dipole curves
  const photonGeo = new THREE.SphereGeometry(0.052, 10, 10);
  const photons: Array<{ mesh: THREE.Mesh; curveIdx: number; phaseOffset: number }> = [];
  for (let c = 0; c < fluxCurves.length; c += 1) {
    const perCurve = 4;
    for (let k = 0; k < perCurve; k += 1) {
      const pMesh = new THREE.Mesh(photonGeo, fluxCoreMat);
      fluxGroup.add(pMesh);
      photons.push({
        mesh: pMesh,
        curveIdx: c,
        phaseOffset: k / perCurve + c * 0.13,
      });
    }
  }

  // 5. Invisible Generous Raycast Hit Box for Direct 3D Magnet Dragging
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.05, 0.95),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.set(-0.22, 0, 0);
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

    // Map 0.5 cm -> x = -3.02 (silver N & S pole tips kiss outer case cleanly without clipping!) .. 15.0 cm -> x = -5.45
    const distNorm = Math.max(0, Math.min(1, (distanceCm - 0.5) / 14.5));
    const targetX = -3.02 - distNorm * 2.43;
    smoothX += (targetX - smoothX) * Math.min(1, dt * 10);
    group.position.x = smoothX;
    group.position.y = -0.66 + Math.sin(timeSec * 1.9) * 0.02;

    // Pulse flux arc intensity with magnetic flux density
    const fluxIntensity = Math.min(1, Math.pow(fluxGauss / 15000, 0.3));
    const shimmer = 0.88 + 0.12 * Math.sin(timeSec * 7.5);
    fluxLineMat.opacity = (0.3 + fluxIntensity * 0.65) * shimmer;
    fluxCoreMat.opacity = 0.45 + fluxIntensity * 0.55;

    // Vivid electric cyan flux shimmer
    if (isMagnetized && fluxGauss > 2500) {
      fluxLineMat.color.setHex(0x38f2ff);
      crimsonEnamelMat.emissiveIntensity = 0.35 + 0.2 * Math.sin(timeSec * 9);
    } else {
      fluxLineMat.color.setHex(0x22d3ee);
      crimsonEnamelMat.emissiveIntensity = hovered ? 0.42 : 0.22;
    }

    // Scale flux arc horizontal reach cleanly so arcs visibly thread through the 6H balance wheel
    const reachScale = 0.88 + (1 - distNorm) * 0.26;
    fluxGroup.scale.set(reachScale, 1, 1);

    // Stream flux photons smoothly from North (+Y) -> through balance wheel -> South (-Y)
    const flowSpeed = 0.45 + fluxIntensity * 1.15;
    for (let i = 0; i < photons.length; i += 1) {
      const p = photons[i];
      const u = (timeSec * flowSpeed + p.phaseOffset) % 1;
      fluxCurves[p.curveIdx].getPoint(u, tmpPt);
      p.mesh.position.copy(tmpPt);
      const pulseSize = 0.65 + 0.55 * Math.sin(u * Math.PI);
      p.mesh.scale.setScalar(pulseSize * (0.75 + fluxIntensity * 0.5));
    }

    dragHaloMat.opacity = hovered ? 0.88 : 0.26 + 0.12 * Math.sin(timeSec * 3.5);
  };

  const dispose = () => {
    northTex.dispose();
    southTex.dispose();
  };

  return {
    group,
    hitMesh,
    updateVisuals,
    dispose,
  };
}
