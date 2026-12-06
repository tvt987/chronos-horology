import * as THREE from 'three';

/**
 * Generates a procedural Swiss Haute Horlogerie warm studio HDRI environment map
 * via PMREMGenerator.fromScene(...) so 18K Rose Gold, Platinum 950, Brushed Titanium,
 * Forged Carbon, and Domed Sapphire catch museum-grade specular highlights.
 */
export function buildWatchAtelierEnvironment(
  renderer: THREE.WebGLRenderer,
  isSoftware = false,
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0c0e14);

  // Studio enclosure dome
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(28, isSoftware ? 16 : 24, isSoftware ? 10 : 16),
    new THREE.MeshBasicMaterial({
      color: 0x10141f,
      side: THREE.BackSide,
    }),
  );
  envScene.add(dome);

  // Overhead warm champagne master softbox (gives Rose Gold its rich luminous sheen)
  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff3de, side: THREE.DoubleSide }),
  );
  topPanel.position.set(0, 12, 4);
  topPanel.rotation.x = Math.PI / 2.2;
  envScene.add(topPanel);

  // Crisp cool-white key reflection strip (upper-left — sharp metallic chamfer glint)
  const leftKey = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 16),
    new THREE.MeshBasicMaterial({ color: 0xe6f0ff, side: THREE.DoubleSide }),
  );
  leftKey.position.set(-11, 5, 7);
  leftKey.lookAt(0, 0, 0);
  envScene.add(leftKey);

  // Warm rose-amber right fill ribbon (enhances bevels & crown flutes)
  const rightRim = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 14),
    new THREE.MeshBasicMaterial({ color: 0xffd7a8, side: THREE.DoubleSide }),
  );
  rightRim.position.set(12, 3, 6);
  rightRim.lookAt(0, 0, 0);
  envScene.add(rightRim);

  // Bright front-top pinpoint highlight strip (sapphire crystal curved catchlight)
  const crystalStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 1.4),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
  );
  crystalStrip.position.set(-2, 7.5, 11);
  crystalStrip.lookAt(0, 0, 0);
  envScene.add(crystalStrip);

  // Broad front champagne salon softbox so +Z bezel & skeleton gears gleam warmly
  const frontSoftbox = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff5e4, side: THREE.DoubleSide }),
  );
  frontSoftbox.position.set(2.0, 3.8, 13.5);
  frontSoftbox.lookAt(0, 0, 0);
  envScene.add(frontSoftbox);

  // Warm walnut & brass lower table bounce card
  const lowerBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 8),
    new THREE.MeshBasicMaterial({ color: 0x5c4428, side: THREE.DoubleSide }),
  );
  lowerBounce.position.set(0, -10, 5);
  lowerBounce.lookAt(0, 0, 0);
  envScene.add(lowerBounce);

  // Rear exhibition rim light (illuminates exhibition caseback clearly)
  const rearStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe8cc, side: THREE.DoubleSide }),
  );
  rearStrip.position.set(0, 4, -12);
  rearStrip.lookAt(0, 0, 0);
  envScene.add(rearStrip);

  // Dark contrast flags for crisp dark/bright metallic transitions
  const darkFlagA = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 12),
    new THREE.MeshBasicMaterial({ color: 0x050608, side: THREE.DoubleSide }),
  );
  darkFlagA.position.set(-7, -2, 10);
  darkFlagA.lookAt(0, 0, 0);
  envScene.add(darkFlagA);

  const renderTarget = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();

  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });

  return renderTarget.texture;
}

/**
 * Procedural Côtes de Genève (Geneva Stripes) texture for movement bridges.
 */
export function createCotesDeGeneveTexture(isSoftware = false): THREE.CanvasTexture {
  const dim = isSoftware ? 128 : 256;
  const canvas = document.createElement('canvas');
  canvas.width = dim;
  canvas.height = dim;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const stripeCount = 12;
    const stripeW = dim / stripeCount;
    const arcStep = isSoftware ? 8 : 6;
    for (let i = 0; i < stripeCount; i += 1) {
      const x = i * stripeW;
      const grad = ctx.createLinearGradient(x, 0, x + stripeW, 0);
      grad.addColorStop(0, '#a6aebc');
      grad.addColorStop(0.22, '#f0f3f7');
      grad.addColorStop(0.55, '#c5ccd8');
      grad.addColorStop(0.88, '#8d96a6');
      grad.addColorStop(1, '#6f7785');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, stripeW, dim);

      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      for (let y = 0; y < dim; y += arcStep) {
        ctx.beginPath();
        ctx.moveTo(x + 1, y);
        ctx.quadraticCurveTo(x + stripeW * 0.5, y + 4, x + stripeW - 1, y);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural Forged Carbon NTPT marbled composite texture.
 */
export function createForgedCarbonTexture(isSoftware = false): THREE.CanvasTexture {
  const dim = isSoftware ? 128 : 256;
  const scale = dim / 256;
  const canvas = document.createElement('canvas');
  canvas.width = dim;
  canvas.height = dim;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#181b22';
    ctx.fillRect(0, 0, dim, dim);

    let seed = 4291;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const flakeCount = isSoftware ? 80 : 140;
    for (let i = 0; i < flakeCount; i += 1) {
      const x = rand() * dim;
      const y = rand() * dim;
      const w = (9 + rand() * 34) * scale;
      const h = (4 + rand() * 12) * scale;
      const angle = rand() * Math.PI;
      const shade = Math.floor(24 + rand() * 52);

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 11}, 0.65)`;
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 3);
      ctx.lineTo(w / 2, -h / 2);
      ctx.lineTo(w / 2.3, h / 2);
      ctx.lineTo(-w / 2.2, h / 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural alligator leather / micro-grain strap texture.
 */
export function createLeatherGrainTexture(isSoftware = false): THREE.CanvasTexture {
  const dim = isSoftware ? 128 : 192;
  const canvas = document.createElement('canvas');
  canvas.width = dim;
  canvas.height = dim;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, dim, dim);
    const rows = 8;
    const cols = 5;
    const cellW = dim / cols;
    const cellH = dim / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = c * cellW + (r % 2) * cellW * 0.25;
        const y = r * cellH;
        const grad = ctx.createRadialGradient(
          x + cellW * 0.5,
          y + cellH * 0.5,
          1.5,
          x + cellW * 0.5,
          y + cellH * 0.5,
          cellW * 0.65,
        );
        grad.addColorStop(0, '#c8c8c8');
        grad.addColorStop(0.75, '#7a7a7a');
        grad.addColorStop(1, '#262626');
        ctx.fillStyle = grad;
        ctx.fillRect(x + 1.5, y + 1.5, cellW - 3, cellH - 3);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
