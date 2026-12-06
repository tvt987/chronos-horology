import * as THREE from 'three';
import {
  createMagneticFieldFluxMaterial,
  mergeCompatibleGeometries,
  normalizePlanarBoxUVs,
  type MagneticFluxShaderHandle,
} from './horologyShaders';

/**
 * Procedural European Burled-Walnut Albedo + Subtle Grain Normal Map (Rule 2: normalScale <= 0.22).
 */
function createGenevaWalnutTextures(isSoftware = false): {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const dim = isSoftware ? 128 : 192;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = dim;
  albedoCanvas.height = dim;
  const actx = albedoCanvas.getContext('2d');

  const normCanvas = document.createElement('canvas');
  normCanvas.width = dim;
  normCanvas.height = dim;
  const nctx = normCanvas.getContext('2d');

  if (actx && nctx) {
    actx.fillStyle = '#4a2e1d';
    actx.fillRect(0, 0, dim, dim);

    nctx.fillStyle = 'rgb(128, 128, 255)';
    nctx.fillRect(0, 0, dim, dim);

    for (let y = 0; y < dim; y += 2) {
      const wave = Math.sin(y * 0.085) * 0.5 + Math.cos(y * 0.21) * 0.5;
      const r = Math.round(68 + wave * 18);
      const g = Math.round(42 + wave * 12);
      const b = Math.round(26 + wave * 8);
      actx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.55)`;
      actx.fillRect(0, y, dim, 2);

      const ny = Math.round(128 + wave * 16);
      nctx.fillStyle = `rgb(128, ${ny}, 252)`;
      nctx.fillRect(0, y, dim, 2);
    }

    // Subtle cathedral grain arcs
    actx.strokeStyle = 'rgba(28, 16, 9, 0.28)';
    actx.lineWidth = 1.5;
    for (let k = 0; k < 10; k += 1) {
      const base = (k * dim) / 10;
      actx.beginPath();
      actx.moveTo(0, base);
      actx.bezierCurveTo(dim * 0.33, base + 9, dim * 0.66, base - 7, dim, base + 3);
      actx.stroke();
    }
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.colorSpace = THREE.SRGBColorSpace;

  const normal = new THREE.CanvasTexture(normCanvas);
  normal.wrapS = THREE.RepeatWrapping;
  normal.wrapT = THREE.RepeatWrapping;

  return { albedo, normal };
}

/**
 * Procedural Racing-Emerald Calfskin Pebble Albedo + Normal Map (Rule 2: normalScale <= 0.18).
 */
function createRacingEmeraldCalfskinTextures(isSoftware = false): {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const dim = isSoftware ? 128 : 192;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = dim;
  albedoCanvas.height = dim;
  const actx = albedoCanvas.getContext('2d');

  const normCanvas = document.createElement('canvas');
  normCanvas.width = dim;
  normCanvas.height = dim;
  const nctx = normCanvas.getContext('2d');

  if (actx && nctx) {
    actx.fillStyle = '#0f3628';
    actx.fillRect(0, 0, dim, dim);

    nctx.fillStyle = 'rgb(128, 128, 255)';
    nctx.fillRect(0, 0, dim, dim);

    let seed = 9187;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const pebbleCount = isSoftware ? 160 : 280;
    for (let i = 0; i < pebbleCount; i += 1) {
      const cx = rand() * dim;
      const cy = rand() * dim;
      const rad = 2.6 + rand() * 3.6;
      const bright = rand() > 0.5 ? 'rgba(29, 88, 66, 0.24)' : 'rgba(7, 28, 20, 0.28)';
      actx.fillStyle = bright;
      actx.beginPath();
      actx.arc(cx, cy, rad, 0, Math.PI * 2);
      actx.fill();

      const nx = Math.round(128 + (rand() - 0.5) * 20);
      const ny = Math.round(128 + (rand() - 0.5) * 20);
      nctx.fillStyle = `rgb(${nx}, ${ny}, 252)`;
      nctx.beginPath();
      nctx.arc(cx, cy, rad * 0.85, 0, Math.PI * 2);
      nctx.fill();
    }
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.colorSpace = THREE.SRGBColorSpace;

  const normal = new THREE.CanvasTexture(normCanvas);
  normal.wrapS = THREE.RepeatWrapping;
  normal.wrapT = THREE.RepeatWrapping;

  return { albedo, normal };
}

/**
 * Builds a smooth subdivided superellipsoid watch display cushion (Rule 1 + Rule 4: zero faceted primitives).
 */
function createSculptedWatchPillowGeometry(
  rx = 1.06,
  ry = 1.62,
  rz = 0.82,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 34, 22);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i += 1) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    // Superellipsoid pillow plumpness (soft rounded rectangular cushion)
    const sx = Math.sign(ux) * Math.pow(Math.abs(ux), 0.76) * rx;
    const sy = Math.sign(uy) * Math.pow(Math.abs(uy), 0.82) * ry;
    // Slight central saddle indentation where watch caseback & strap seat
    const strapIndent = 1.0 - 0.11 * Math.exp(-ux * ux * 2.6);
    const sz = Math.sign(uz) * Math.pow(Math.abs(uz), 0.84) * rz * strapIndent;

    pos.setXYZ(i, sx, sy, sz);
  }
  geo.computeVertexNormals();
  normalizePlanarBoxUVs(geo, 0.58);
  return geo;
}

export interface GenevaWatchmakerBenchAssembly {
  group: THREE.Group;
  cradleGroup: THREE.Group;
  gaussSensorFlux: MagneticFluxShaderHandle;
  update: (params: {
    retractCradle: number;
    orbitYaw: number;
    orbitPitch: number;
    timeSec: number;
    fluxGauss: number;
    isMagnetized: boolean;
    lumeNight: boolean;
    daylightSalon: boolean;
  }) => void;
  dispose: () => void;
}

/**
 * Constructs the Geneva Master-Watchmaker Walnut & Racing-Emerald Calfskin Cushion Bench:
 *  - Beveled European burled-walnut workbench slab (`y = -2.84`) with brass horological scale
 *  - Saddle-stitched Racing-Emerald calfskin desk pad (`y = -2.77`)
 *  - Machined satin-brass watchmaker cradle pedestal bolted with 4 knurled brass thumbscrews
 *  - Plump sculpted Racing-Emerald calfskin cushion (`(0, -0.02, -1.16)`) seating the timepiece firmly
 *  - Machined brass loupe rest + 10x apochromatic brass loupe on the right bench wing
 *  - Calibrated Gauss reference sensor dock on the left bench wing (uses `MagneticFieldFluxGLSL`)
 */
export function createGenevaWatchmakerBenchAssembly(
  isSoftware = false,
): GenevaWatchmakerBenchAssembly {
  const group = new THREE.Group();
  group.name = 'GenevaMasterWatchmakerBench';

  const walnutTex = createGenevaWalnutTextures(isSoftware);
  const calfskinTex = createRacingEmeraldCalfskinTextures(isSoftware);

  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: walnutTex.albedo,
    normalMap: walnutTex.normal,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.36,
    metalness: 0.08,
  });

  const calfskinMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: calfskinTex.albedo,
    normalMap: calfskinTex.normal,
    normalScale: new THREE.Vector2(0.16, 0.16),
    roughness: 0.62,
    metalness: 0.06,
  });

  const cushionCalfskinMat = new THREE.MeshStandardMaterial({
    color: 0x164a37,
    map: calfskinTex.albedo,
    normalMap: calfskinTex.normal,
    normalScale: new THREE.Vector2(0.15, 0.15),
    roughness: 0.54,
    metalness: 0.08,
  });

  const satinBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd9b366,
    metalness: 0.91,
    roughness: 0.24,
  });

  const darkAnodizedMat = new THREE.MeshStandardMaterial({
    color: 0x151920,
    metalness: 0.78,
    roughness: 0.32,
  });

  const loupeGlassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    emissive: 0x1e3a8a,
    emissiveIntensity: 0.18,
    metalness: 0.2,
    roughness: 0.08,
    transparent: true,
    opacity: 0.58,
  });

  // --------------------------------------------------------------------------
  // 1. European Burled-Walnut Master Watchmaker Bench Top (`y = -2.84`)
  //    Clean rear boundary at z = -3.05 so the seated Maître Horloger rests behind the bench.
  // --------------------------------------------------------------------------
  const benchRect = new THREE.Shape();
  const bw = 7.4;
  const bd = 3.9;
  const br = 0.36;
  benchRect.moveTo(-bw + br, -bd);
  benchRect.lineTo(bw - br, -bd);
  benchRect.quadraticCurveTo(bw, -bd, bw, -bd + br);
  benchRect.lineTo(bw, bd - br);
  benchRect.quadraticCurveTo(bw, bd, bw - br, bd);
  benchRect.lineTo(-bw + br, bd);
  benchRect.quadraticCurveTo(-bw, bd, -bw, bd - br);
  benchRect.lineTo(-bw, -bd + br);
  benchRect.quadraticCurveTo(-bw, -bd, -bw + br, -bd);

  const benchSlabGeo = new THREE.ExtrudeGeometry(benchRect, {
    depth: 0.48,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.045,
    bevelSegments: 3,
    curveSegments: 16,
  });
  benchSlabGeo.rotateX(Math.PI / 2);
  normalizePlanarBoxUVs(benchSlabGeo, 0.42);

  benchSlabGeo.translate(0, -2.84, 0.85);
  const frontLipGeo = new THREE.BoxGeometry(14.5, 0.11, 0.22);
  frontLipGeo.translate(0, -2.79, 4.55);
  const mergedWalnutGeo = mergeCompatibleGeometries([benchSlabGeo, frontLipGeo], 0.44);
  const benchSlabMesh = new THREE.Mesh(mergedWalnutGeo, walnutMat);
  benchSlabMesh.receiveShadow = true;
  group.add(benchSlabMesh);

  const brassRuleGeo = new THREE.BoxGeometry(10.8, 0.022, 0.14);
  brassRuleGeo.translate(0, -2.775, 2.32);

  // --------------------------------------------------------------------------
  // 2. Saddle-Stitched Racing-Emerald Calfskin Bench Mat (`y = -2.77`)
  // --------------------------------------------------------------------------
  const matShape = new THREE.Shape();
  const mw = 4.65;
  const md = 2.54;
  const mr = 0.22;
  matShape.moveTo(-mw + mr, -md);
  matShape.lineTo(mw - mr, -md);
  matShape.quadraticCurveTo(mw, -md, mw, -md + mr);
  matShape.lineTo(mw, md - mr);
  matShape.quadraticCurveTo(mw, md, mw - mr, md);
  matShape.lineTo(-mw + mr, md);
  matShape.quadraticCurveTo(-mw, md, -mw, md - mr);
  matShape.lineTo(-mw, -md + mr);
  matShape.quadraticCurveTo(-mw, -md, -mw + mr, -md);

  const benchMatGeo = new THREE.ExtrudeGeometry(matShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 12,
  });
  benchMatGeo.rotateX(Math.PI / 2);
  normalizePlanarBoxUVs(benchMatGeo, 0.55);

  const benchMatMesh = new THREE.Mesh(benchMatGeo, calfskinMat);
  benchMatMesh.position.set(0, -2.775, -0.21);
  benchMatMesh.receiveShadow = true;
  group.add(benchMatMesh);

  const matTrimGeo = new THREE.BoxGeometry(9.05, 0.016, 0.045);
  matTrimGeo.translate(0, -2.762, 2.18);
  const rearInlayGeo = new THREE.BoxGeometry(13.6, 0.016, 0.05);
  rearInlayGeo.translate(0, -2.778, -2.92);
  const mergedBenchBrassGeo = mergeCompatibleGeometries(
    [brassRuleGeo, matTrimGeo, rearInlayGeo],
    0.5,
  );
  const frontTrim = new THREE.Mesh(mergedBenchBrassGeo, satinBrassMat);
  frontTrim.receiveShadow = true;
  group.add(frontTrim);

  // --------------------------------------------------------------------------
  // 3. Machined Satin-Brass Watchmaker Cradle & Sculpted Calfskin Cushion
  // --------------------------------------------------------------------------
  const cradleGroup = new THREE.Group();
  group.add(cradleGroup);

  // Stepped circular brass pedestal foot seated flush on calfskin mat (`y = -2.77, z = -0.82`)
  const plinthPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(1.86, 0),
    new THREE.Vector2(1.80, 0.09),
    new THREE.Vector2(1.52, 0.16),
    new THREE.Vector2(0.64, 0.26),
    new THREE.Vector2(0.46, 0.78),
    new THREE.Vector2(0.56, 0.94),
    new THREE.Vector2(0, 0.94),
  ];
  const plinthGeo = new THREE.LatheGeometry(plinthPts, 40);
  plinthGeo.translate(0, -2.77, -0.82);

  // 4 Knurled Brass Mounting Thumbscrews bolting plinth to bench (`1` InstancedMesh!)
  const boltGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.08, 16);
  const boltsInstanced = new THREE.InstancedMesh(boltGeo, satinBrassMat, 4);
  const dummy = new THREE.Object3D();
  const boltAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  boltAngles.forEach((ang, idx) => {
    dummy.position.set(Math.cos(ang) * 1.54, -2.62, -0.82 + Math.sin(ang) * 1.54);
    dummy.rotation.set(0, ang, 0);
    dummy.updateMatrix();
    boltsInstanced.setMatrixAt(idx, dummy.matrix);
  });
  boltsInstanced.instanceMatrix.needsUpdate = true;
  cradleGroup.add(boltsInstanced);

  // Rear Y-Yoke Brass Cradle Arms embracing the Calfskin Watch Pillow
  const yokeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.18, -0.15, -1.16),
    new THREE.Vector3(-1.14, -1.25, -1.12),
    new THREE.Vector3(0, -1.86, -0.88),
    new THREE.Vector3(1.14, -1.25, -1.12),
    new THREE.Vector3(1.18, -0.15, -1.16),
  ]);
  const yokeGeo = new THREE.TubeGeometry(yokeCurve, 40, 0.085, 12, false);

  // Forward Gooseneck Stem + Satin-Brass Lower Case U-Saddle visibly cupping 5H/7H case flanks at z = -0.05!
  const frontStemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -2.42, -0.82),
    new THREE.Vector3(0, -2.18, -0.36),
    new THREE.Vector3(0, -2.02, -0.05),
  ]);
  const frontStemGeo = new THREE.TubeGeometry(frontStemCurve, 18, 0.13, 12, false);

  const frontSaddleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.54, -1.32, -0.05),
    new THREE.Vector3(-1.26, -1.72, -0.05),
    new THREE.Vector3(-0.74, -2.01, -0.05),
    new THREE.Vector3(0, -2.05, -0.05),
    new THREE.Vector3(0.74, -2.01, -0.05),
    new THREE.Vector3(1.26, -1.72, -0.05),
    new THREE.Vector3(1.54, -1.32, -0.05),
  ]);
  const frontSaddleGeo = new THREE.TubeGeometry(frontSaddleCurve, 36, 0.092, 12, false);

  const saddleJawLeft = new THREE.BoxGeometry(0.32, 0.12, 0.34);
  saddleJawLeft.rotateZ(0.56);
  saddleJawLeft.translate(-1.34, -1.52, -0.05);
  const saddleJawRight = new THREE.BoxGeometry(0.32, 0.12, 0.34);
  saddleJawRight.rotateZ(-0.56);
  saddleJawRight.translate(1.34, -1.52, -0.05);

  const mergedCradleBrassGeo = mergeCompatibleGeometries(
    [plinthGeo, yokeGeo, frontStemGeo, frontSaddleGeo, saddleJawLeft, saddleJawRight],
    0.5,
  );
  const yokeMesh = new THREE.Mesh(mergedCradleBrassGeo, satinBrassMat);
  yokeMesh.castShadow = true;
  yokeMesh.receiveShadow = true;
  cradleGroup.add(yokeMesh);

  // Machined Brass Cushion End-Caps (`x = ±1.12`) locking yoke arms into the calfskin pillow
  const capGeo = new THREE.CylinderGeometry(0.32, 0.28, 0.14, 28);
  capGeo.rotateZ(Math.PI / 2);
  const capInstanced = new THREE.InstancedMesh(capGeo, satinBrassMat, 2);
    [-1.12, 1.12].forEach((cx, idx) => {
    dummy.position.set(cx, -0.08, -1.16);
    dummy.rotation.set(0, 0, idx === 0 ? Math.PI : 0);
    dummy.updateMatrix();
    capInstanced.setMatrixAt(idx, dummy.matrix);
  });
  capInstanced.instanceMatrix.needsUpdate = true;
  cradleGroup.add(capInstanced);

  // Plump Sculpted Racing-Emerald Calfskin Cushion (`(0, -0.02, -1.16)`)
  // Watch caseback is at `z = -0.31`, pillow front face is at `-1.16 + 0.82 = -0.34` -> 0.03 snug contact!
  const pillowRoot = new THREE.Group();
  pillowRoot.position.set(0, -0.02, -1.16);
  cradleGroup.add(pillowRoot);

  const pillowGeo = createSculptedWatchPillowGeometry(1.06, 1.62, 0.82);
  const pillowMesh = new THREE.Mesh(pillowGeo, cushionCalfskinMat);
  pillowMesh.castShadow = true;
  pillowMesh.receiveShadow = true;
  pillowRoot.add(pillowMesh);

  const pL = new THREE.TorusGeometry(1.06, 0.018, 10, 36);
  pL.scale(1.0, 1.52, 0.78);
  pL.rotateY(Math.PI / 2);
  pL.translate(-0.92, 0, 0);
  const pR = pL.clone();
  pR.translate(1.84, 0, 0);
  pillowRoot.add(new THREE.Mesh(mergeCompatibleGeometries([pL, pR], 0.5), satinBrassMat));

  // --------------------------------------------------------------------------
  // 4. Right Wing: Machined Satin-Brass Loupe Rest & 10x Watchmaker Loupe
  // --------------------------------------------------------------------------
  const loupeDockGroup = new THREE.Group();
  loupeDockGroup.position.set(3.28, -2.77, 0.72);
  loupeDockGroup.rotation.y = -0.38;
  group.add(loupeDockGroup);

  const restPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.68, 0),
    new THREE.Vector2(0.65, 0.08),
    new THREE.Vector2(0.56, 0.14),
    new THREE.Vector2(0.48, 0.14),
    new THREE.Vector2(0.46, 0.05),
    new THREE.Vector2(0, 0.05),
  ];
  const loupeRestGeo = new THREE.LatheGeometry(restPts, 32);
  const loupeCollarGeo = new THREE.TorusGeometry(0.49, 0.028, 10, 32);
  loupeCollarGeo.rotateX(Math.PI / 2);
  loupeCollarGeo.translate(0, 0.34, 0);
  const toolShaftGeo = new THREE.CylinderGeometry(0.036, 0.032, 1.45, 14);
  toolShaftGeo.rotateZ(Math.PI / 2);
  toolShaftGeo.rotateY(0.24);
  toolShaftGeo.translate(-0.15, 0.036, 0.92);
  const loupeBrassMerged = new THREE.Mesh(
    mergeCompatibleGeometries([loupeRestGeo, loupeCollarGeo, toolShaftGeo], 0.6),
    satinBrassMat,
  );
  loupeBrassMerged.receiveShadow = true;
  loupeDockGroup.add(loupeBrassMerged);

  const loupePts = [
    new THREE.Vector2(0.44, 0.05),
    new THREE.Vector2(0.52, 0.22),
    new THREE.Vector2(0.48, 0.46),
    new THREE.Vector2(0.37, 0.62),
    new THREE.Vector2(0.42, 0.74),
    new THREE.Vector2(0.34, 0.78),
  ];
  const loupeBodyGeo = normalizePlanarBoxUVs(new THREE.LatheGeometry(loupePts, 32), 0.6);
  const loupeBodyMesh = new THREE.Mesh(loupeBodyGeo, darkAnodizedMat);
  loupeBodyMesh.receiveShadow = true;
  loupeDockGroup.add(loupeBodyMesh);

  const loupeLensMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42),
    loupeGlassMat,
  );
  loupeLensMesh.position.y = 0.66;
  loupeDockGroup.add(loupeLensMesh);

  // --------------------------------------------------------------------------
  // 5. Left Wing: Recessed Brass Parts Dish & Gauss Sensor Micrometer Dock
  // --------------------------------------------------------------------------
  const leftDockGroup = new THREE.Group();
  leftDockGroup.position.set(-3.35, -2.77, 0.45);
  group.add(leftDockGroup);

  const dishPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.62, 0),
    new THREE.Vector2(0.58, 0.11),
    new THREE.Vector2(0.49, 0.11),
    new THREE.Vector2(0.44, 0.03),
    new THREE.Vector2(0, 0.03),
  ];
  const dishGeo = normalizePlanarBoxUVs(new THREE.LatheGeometry(dishPts, 32), 0.6);
  const dishMesh = new THREE.Mesh(dishGeo, satinBrassMat);
    dishMesh.receiveShadow = true;
  leftDockGroup.add(dishMesh);

  // Active Gauss Flux Calibration Ring on the left watchmaker dock (ensures MagneticFieldFluxGLSL is active at T=0!)
  const gaussSensorFlux = createMagneticFieldFluxMaterial(0.55);
  const sensorRingGeo = new THREE.TorusGeometry(0.52, 0.022, 12, 48);
  sensorRingGeo.rotateX(Math.PI / 2);
  const sensorRingMesh = new THREE.Mesh(sensorRingGeo, gaussSensorFlux.material);
  sensorRingMesh.position.y = 0.115;
  leftDockGroup.add(sensorRingMesh);

  const baseCradleY = 0;

  return {
    group,
    cradleGroup,
    gaussSensorFlux,
    update: ({
      retractCradle,
      orbitYaw,
      orbitPitch,
      timeSec,
      fluxGauss,
      isMagnetized,
      lumeNight,
      daylightSalon,
    }) => {
      // Smoothly lower/hide cradle when inspecting rear exhibition caseback or full 7-layer exploded calibre
      const clampedRetract = Math.max(0, Math.min(1, retractCradle));
      cradleGroup.position.y = baseCradleY - clampedRetract * 1.45;
      cradleGroup.visible = clampedRetract < 0.92;

      // Coupled subtle pillow orientation when orbiting watch near hero view
      pillowRoot.rotation.y = orbitYaw * 0.85;
      pillowRoot.rotation.x = orbitPitch * 0.65;

      walnutMat.roughness = daylightSalon ? 0.32 : lumeNight ? 0.44 : 0.36;
      calfskinMat.roughness = daylightSalon ? 0.56 : 0.62;

      gaussSensorFlux.update({
        timeSec,
        fluxGauss: Math.max(120, fluxGauss),
        isMagnetized,
        opacityScale: lumeNight ? 0.72 : 0.48,
      });
    },
    dispose: () => {
      walnutTex.albedo.dispose();
      walnutTex.normal.dispose();
      calfskinTex.albedo.dispose();
      calfskinTex.normal.dispose();
      gaussSensorFlux.material.dispose();
    },
  };
}
