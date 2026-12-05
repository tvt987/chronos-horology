import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Safely merges heterogeneous Three.js BufferGeometries (mixing indexed Cylinder/Box/Torus
 * with non-indexed ExtrudeGeometry) by converting all inputs to non-indexed {position, normal, uv}.
 */
export function mergeCompatibleGeometries(
  parts: THREE.BufferGeometry[],
  planarUvScale?: number,
): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  for (const raw of parts) {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute('position');
    if (!g.getAttribute('uv') && pos) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    prepared.push(g);
    raw.dispose();
  }
  const merged = mergeGeometries(prepared, false);
  for (const p of prepared) {
    p.dispose();
  }
  if (!merged) {
    return new THREE.BufferGeometry();
  }
  return planarUvScale !== undefined ? normalizePlanarBoxUVs(merged, planarUvScale) : merged;
}

/**
 * Rule 2 — World-Space Planar/Box UV Normalization:
 * Projects UVs uniformly across top/bottom (XY), front/back (XZ), and left/right (YZ)
 * faces using consistent world-space texel density (`texelScale >= 0.35`) so beveled
 * ExtrudeGeometry and LatheGeometry caps exhibit zero stretched aprons or zebra stripes.
 */
export function normalizePlanarBoxUVs(
  geometry: THREE.BufferGeometry,
  texelScale = 0.45,
): THREE.BufferGeometry {
  if (!geometry.getAttribute('normal')) {
    geometry.computeVertexNormals();
  }
  const pos = geometry.getAttribute('position');
  const norm = geometry.getAttribute('normal');
  if (!pos || !norm) return geometry;

  const scale = Math.max(0.35, texelScale);
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (az >= ax && az >= ay) {
      u = x * scale;
      v = y * scale;
    } else if (ay >= ax) {
      u = x * scale;
      v = z * scale;
    } else {
      u = z * scale;
      v = y * scale;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geometry;
}

// ============================================================================
// 1. CotesDeGeneveGuillocheGLSL — Anisotropic Geneva Stripes & Clous de Paris
// ============================================================================
const COTES_VERTEX = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    #ifdef USE_INSTANCING
      vec4 instPos = instanceMatrix * vec4(position, 1.0);
      vec3 instNorm = mat3(instanceMatrix) * normal;
    #else
      vec4 instPos = vec4(position, 1.0);
      vec3 instNorm = normal;
    #endif
    vLocalPos = instPos.xyz;
    vec4 worldPos = modelMatrix * instPos;
    vWorldNormal = normalize(mat3(modelMatrix) * instNorm);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const COTES_FRAGMENT = /* glsl */ `
  uniform vec3 uBridgeColor;
  uniform vec3 uAccentColor;
  uniform vec3 uLightDir;
  uniform float uLumeFactor;
  uniform float uDaylightFactor;

  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(uLightDir);

    // Planar-normalized local coordinates (zero UV seam distortion)
    vec2 p = vLocalPos.xy * 0.85;
    float r = length(p);

    // 1. Classic Côtes de Genève vertical brushed bands with curved abrasive micro-arcs
    float bandPhase = fract(p.x * 5.2 + 0.5);
    float bandProfile = smoothstep(0.0, 0.24, bandPhase) * (1.0 - 0.52 * smoothstep(0.24, 1.0, bandPhase));
    float microArc = sin((p.y + 0.14 * sin(bandPhase * 3.14159265)) * 92.0) * 0.045;

    // 2. Radial Clous de Paris sunray guilloché on outer perimeter bridges
    float angle = atan(p.y, p.x);
    float clous = sin(r * 46.0) * cos(angle * 36.0) * 0.065;
    float guillocheMix = smoothstep(0.72, 1.18, r);
    float relief = mix((bandProfile - 0.5) * 0.18 + microArc, clous, guillocheMix);

    // Bounded relief perturbation (Rule 2: normalScale <= 0.22)
    vec3 T = normalize(vec3(1.0, 0.12 * cos(p.x * 16.0), 0.0));
    vec3 Np = normalize(N + T * clamp(relief, -0.20, 0.20));

    vec3 H = normalize(L + V);
    float ndotl = max(dot(Np, L), 0.0);
    float ndoth = max(dot(Np, H), 0.0);

    // Anisotropic brushed metal lobe + secondary cool salon fill lobe
    float specPrimary = pow(ndoth, 42.0) * (0.68 + 0.42 * bandProfile);
    vec3 fillDir = normalize(vec3(-0.65, 0.45, 0.62));
    float fillDiff = max(dot(Np, fillDir), 0.0) * 0.38;
    float fresnel = pow(1.0 - max(dot(Np, V), 0.0), 3.0);

    float ambientScale = mix(0.42, 0.64, uDaylightFactor) * mix(1.0, 0.28, uLumeFactor);
    float keyScale = mix(1.05, 1.32, uDaylightFactor) * mix(1.0, 0.25, uLumeFactor);

    vec3 baseTint = mix(uBridgeColor, uBridgeColor * 1.24, bandProfile * 0.55);
    vec3 lit = baseTint * (ambientScale + (ndotl * 0.85 + fillDiff) * keyScale);
    lit += mix(baseTint, uAccentColor, 0.45) * specPrimary * keyScale * 0.95;
    lit += uAccentColor * fresnel * 0.14 * mix(1.0, 0.4, uLumeFactor);

    gl_FragColor = vec4(lit, 1.0);
  }
`;

export interface CotesDeGeneveShaderHandle {
  material: THREE.ShaderMaterial;
  setAppearance: (params: {
    bridgeHex: string;
    accentHex: string;
    lumeNight: boolean;
    daylightSalon: boolean;
  }) => void;
}

export function createCotesDeGeneveGuillocheMaterial(): CotesDeGeneveShaderHandle {
  const material = new THREE.ShaderMaterial({
    vertexShader: COTES_VERTEX,
    fragmentShader: COTES_FRAGMENT,
    uniforms: {
      uBridgeColor: { value: new THREE.Color('#2a303d') },
      uAccentColor: { value: new THREE.Color('#e2c178') },
      uLightDir: { value: new THREE.Vector3(0.52, 0.64, 0.76).normalize() },
      uLumeFactor: { value: 0.0 },
      uDaylightFactor: { value: 0.0 },
    },
  });
  material.userData.tvtCustomShader = 'CotesDeGeneveGuillocheGLSL';

  return {
    material,
    setAppearance: ({ bridgeHex, accentHex, lumeNight, daylightSalon }) => {
      (material.uniforms.uBridgeColor.value as THREE.Color).set(bridgeHex);
      (material.uniforms.uAccentColor.value as THREE.Color).set(accentHex);
      material.uniforms.uLumeFactor.value = lumeNight ? 1.0 : 0.0;
      material.uniforms.uDaylightFactor.value = daylightSalon ? 1.0 : 0.0;
    },
  };
}

// ============================================================================
// 2. SapphireCrystalARGLSL — Domed Double-AR Blue-Violet Fresnel Sapphire
// ============================================================================
const SAPPHIRE_VERTEX = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SAPPHIRE_FRAGMENT = /* glsl */ `
  uniform vec3 uLightDir;
  uniform float uLumeFactor;
  uniform float uDaylightFactor;

  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(uLightDir);
    vec3 H = normalize(L + V);

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 4.0);

    // Diamond-lapped outer bevel highlight near r = 1.54..1.62
    float radial = length(vLocalPos.xy);
    float bevelEdge = smoothstep(1.46, 1.61, radial);

    // Overhead Geneva softbox curved specular catchlight
    float specSoftbox = pow(max(dot(N, H), 0.0), 96.0);
    vec3 secondaryH = normalize(normalize(vec3(-0.55, 0.72, 0.85)) + V);
    float specStrip = pow(max(dot(N, secondaryH), 0.0), 64.0) * 0.45;

    // Dual-AR interference tint (sapphire blue -> subtle violet at grazing angle)
    vec3 arBlue = vec3(0.42, 0.72, 1.0);
    vec3 arViolet = vec3(0.56, 0.52, 0.98);
    vec3 arTint = mix(arBlue, arViolet, smoothstep(0.25, 0.95, fresnel));

    float envScale = mix(1.0, 1.25, uDaylightFactor) * mix(1.0, 0.55, uLumeFactor);
    vec3 color = arTint * (fresnel * 0.85 + bevelEdge * 0.35) * envScale;
    color += vec3(0.95, 0.98, 1.0) * (specSoftbox + specStrip) * envScale;

    // Keep head-on dial view ultra-clear (< 0.5 opacity everywhere for Rule 13 LOS)
    float alpha = clamp(0.025 + fresnel * 0.24 + bevelEdge * 0.11 + (specSoftbox + specStrip) * 0.32, 0.025, 0.42);
    gl_FragColor = vec4(color, alpha);
  }
`;

export interface SapphireShaderHandle {
  material: THREE.ShaderMaterial;
  setLighting: (lumeNight: boolean, daylightSalon: boolean) => void;
}

export function createSapphireCrystalARMaterial(): SapphireShaderHandle {
  const material = new THREE.ShaderMaterial({
    vertexShader: SAPPHIRE_VERTEX,
    fragmentShader: SAPPHIRE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uLightDir: { value: new THREE.Vector3(0.45, 0.68, 0.82).normalize() },
      uLumeFactor: { value: 0.0 },
      uDaylightFactor: { value: 0.0 },
    },
  });
  material.userData.tvtCustomShader = 'SapphireCrystalARGLSL';

  return {
    material,
    setLighting: (lumeNight, daylightSalon) => {
      material.uniforms.uLumeFactor.value = lumeNight ? 1.0 : 0.0;
      material.uniforms.uDaylightFactor.value = daylightSalon ? 1.0 : 0.0;
    },
  };
}

// ============================================================================
// 3. SuperLumiNovaNightGLSL — Swiss BGW9 Nocturnal Cyan-Emerald Luminescence
// ============================================================================
const LUME_VERTEX = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    #ifdef USE_INSTANCING
      vec4 instPos = instanceMatrix * vec4(position, 1.0);
      vec3 instNorm = mat3(instanceMatrix) * normal;
    #else
      vec4 instPos = vec4(position, 1.0);
      vec3 instNorm = normal;
    #endif
    vec4 worldPos = modelMatrix * instPos;
    vWorldNormal = normalize(mat3(modelMatrix) * instNorm);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const LUME_FRAGMENT = /* glsl */ `
  uniform vec3 uDayColor;
  uniform vec3 uLumeColor;
  uniform float uLumeFactor;
  uniform float uTime;

  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(vec3(0.45, 0.62, 0.78));

    float diff = 0.56 + 0.44 * max(dot(N, L), 0.0);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 2.2);

    // Studio daylight ceramic Super-LumiNova pigment
    vec3 studioPigment = uDayColor * diff + uLumeColor * 0.08;

    // Nocturnal BGW9 cyan-emerald phosphorescence
    float pulse = 0.95 + 0.05 * sin(uTime * 2.4);
    vec3 nightGlow = mix(uLumeColor, vec3(0.76, 1.0, 0.97), 0.36 + 0.30 * (1.0 - rim)) * (2.45 * pulse + rim * 0.75);

    vec3 finalCol = mix(studioPigment, nightGlow, clamp(uLumeFactor, 0.0, 1.0));
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export interface SuperLumiNovaShaderHandle {
  material: THREE.ShaderMaterial;
  update: (params: { lumeHex: string; lumeNight: boolean; timeSec: number }) => void;
}

export function createSuperLumiNovaNightMaterial(): SuperLumiNovaShaderHandle {
  const material = new THREE.ShaderMaterial({
    vertexShader: LUME_VERTEX,
    fragmentShader: LUME_FRAGMENT,
    uniforms: {
      uDayColor: { value: new THREE.Color('#eef9fc') },
      uLumeColor: { value: new THREE.Color('#00f5d4') },
      uLumeFactor: { value: 0.0 },
      uTime: { value: 0.0 },
    },
  });
  material.userData.tvtCustomShader = 'SuperLumiNovaNightGLSL';

  return {
    material,
    update: ({ lumeHex, lumeNight, timeSec }) => {
      (material.uniforms.uLumeColor.value as THREE.Color).set(lumeNight ? '#00f5d4' : lumeHex);
      material.uniforms.uLumeFactor.value = lumeNight ? 1.0 : 0.0;
      material.uniforms.uTime.value = timeSec;
    },
  };
}

// ============================================================================
// 4. MagneticFieldFluxGLSL — Dipole Gauss Field Ribbons & Perturbation Waves
// ============================================================================
const FLUX_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FLUX_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFluxNorm;
  uniform float uMagnetized;
  uniform float uOpacityScale;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vViewDir);
    float core = pow(abs(dot(N, V)), 0.75);

    float speed = 2.4 + uFluxNorm * 5.2;
    float packetA = 0.5 + 0.5 * sin(vUv.x * 25.1327 - uTime * speed);
    float packetB = 0.5 + 0.5 * sin(vUv.x * 50.2654 - uTime * speed * 1.35 + 1.1);
    float wave = pow(packetA, 3.0) * 0.72 + pow(packetB, 5.0) * 0.45;

    // Fade cleanly into North (vUv.x=0) & South (vUv.x=1) pole tips
    float endTaper = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);

    vec3 cyanDiamagnetic = vec3(0.14, 0.85, 0.96);
    vec3 crimsonAlert = vec3(0.98, 0.26, 0.44);
    vec3 baseCol = mix(cyanDiamagnetic, mix(cyanDiamagnetic, crimsonAlert, 0.62), uMagnetized);
    vec3 color = mix(baseCol, vec3(0.92, 0.99, 1.0), wave * 0.55);

    float alpha = clamp((0.26 + uFluxNorm * 0.52 + wave * 0.42) * core * endTaper * uOpacityScale, 0.0, 0.94);
    gl_FragColor = vec4(color, alpha);
  }
`;

export interface MagneticFluxShaderHandle {
  material: THREE.ShaderMaterial;
  update: (params: {
    timeSec: number;
    fluxGauss: number;
    isMagnetized: boolean;
    opacityScale?: number;
  }) => void;
}

export function createMagneticFieldFluxMaterial(initialOpacityScale = 1.0): MagneticFluxShaderHandle {
  const material = new THREE.ShaderMaterial({
    vertexShader: FLUX_VERTEX,
    fragmentShader: FLUX_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0.0 },
      uFluxNorm: { value: 0.35 },
      uMagnetized: { value: 0.0 },
      uOpacityScale: { value: initialOpacityScale },
    },
  });
  material.userData.tvtCustomShader = 'MagneticFieldFluxGLSL';

  return {
    material,
    update: ({ timeSec, fluxGauss, isMagnetized, opacityScale = 1.0 }) => {
      material.uniforms.uTime.value = timeSec;
      material.uniforms.uFluxNorm.value = Math.max(0.12, Math.min(1.0, Math.pow(fluxGauss / 15000, 0.32)));
      material.uniforms.uMagnetized.value = isMagnetized ? 1.0 : 0.0;
      material.uniforms.uOpacityScale.value = opacityScale;
    },
  };
}

// ============================================================================
// 5. GenevaSalonCoveGLSL — Radial Architectural Watchmaker Salon Cove Backdrop
// ============================================================================
const COVE_VERTEX = /* glsl */ `
  varying vec3 vDir;

  void main() {
    vDir = normalize(position);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const COVE_FRAGMENT = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uBaseColor;
  uniform vec3 uWarmHaloColor;
  uniform float uHaloStrength;

  varying vec3 vDir;

  void main() {
    vec3 d = normalize(vDir);
    float elev = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);

    vec3 grad = mix(uBaseColor, uMidColor, smoothstep(0.18, 0.56, elev));
    grad = mix(grad, uZenithColor, smoothstep(0.54, 0.96, elev));

    // Radial architectural salon cove spotlight behind the timepiece (-Z / upper-left softbox)
    vec3 keySpotDir = normalize(vec3(-0.18, 0.16, -0.96));
    float spot = pow(max(dot(d, keySpotDir), 0.0), 3.2);
    vec3 rimSpotDir = normalize(vec3(0.32, 0.28, 0.90));
    float backSpot = pow(max(dot(d, rimSpotDir), 0.0), 4.0);

    // Subtle architectural linen-plaster vertical panelling flute modulation
    float panelling = sin(atan(d.x, d.z) * 28.0) * 0.012 * (1.0 - abs(d.y));

    vec3 finalColor = grad + uWarmHaloColor * (spot * uHaloStrength + backSpot * uHaloStrength * 0.55) + panelling;
    gl_FragColor = vec4(max(finalColor, vec3(0.0)), 1.0);
  }
`;

export interface GenevaSalonCoveHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setAtmosphere: (mode: 'salon' | 'daylight' | 'lume' | 'nocturne') => void;
  dispose: () => void;
}

export function createGenevaSalonCoveDome(): GenevaSalonCoveHandle {
  const material = new THREE.ShaderMaterial({
    vertexShader: COVE_VERTEX,
    fragmentShader: COVE_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color('#1d4b39') },
      uMidColor: { value: new THREE.Color('#0f2c21') },
      uBaseColor: { value: new THREE.Color('#071510') },
      uWarmHaloColor: { value: new THREE.Color('#d8b263') },
      uHaloStrength: { value: 0.16 },
    },
  });
  material.userData.tvtCustomShader = 'GenevaSalonCoveGLSL';

  const geo = new THREE.SphereGeometry(34, 24, 16);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'GenevaSalonCoveDome';
  mesh.renderOrder = -10;

  return {
    mesh,
    material,
    setAtmosphere: (mode) => {
      const z = material.uniforms.uZenithColor.value as THREE.Color;
      const m = material.uniforms.uMidColor.value as THREE.Color;
      const b = material.uniforms.uBaseColor.value as THREE.Color;
      const h = material.uniforms.uWarmHaloColor.value as THREE.Color;

      if (mode === 'daylight') {
        z.set('#f6efe2');
        m.set('#e4d8c3');
        b.set('#bfae93');
        h.set('#fff9ee');
        material.uniforms.uHaloStrength.value = 0.28;
      } else if (mode === 'lume') {
        z.set('#081a2c');
        m.set('#040d18');
        b.set('#02050a');
        h.set('#0ea5e9');
        material.uniforms.uHaloStrength.value = 0.18;
      } else if (mode === 'nocturne') {
        z.set('#143528');
        m.set('#091c15');
        b.set('#040d09');
        h.set('#c89d46');
        material.uniforms.uHaloStrength.value = 0.14;
      } else {
        z.set('#1e4d3a');
        m.set('#102f23');
        b.set('#071711');
        h.set('#e2be72');
        material.uniforms.uHaloStrength.value = 0.19;
      }
    },
    dispose: () => {
      geo.dispose();
      material.dispose();
    },
  };
}
