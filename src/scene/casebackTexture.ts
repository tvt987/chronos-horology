import * as THREE from 'three';
import { sanitizeEngraving } from '../engines/boutiqueEngine';

export interface CasebackTextureParams {
  calibreCode: string;
  jewels: number;
  waterResistanceM: number;
  metalHex: string;
  engraving: string;
  serialNumber: string;
  isDarkMetal?: boolean;
  isSoftware?: boolean;
}

/**
 * Draws text cleanly along a circular arc on a 2D canvas context.
 */
function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  centerAngleRad: number,
  charSpacingRad: number,
  invertBottom = false,
): void {
  const chars = Array.from(text);
  const totalAngle = (chars.length - 1) * charSpacingRad;
  const startAngle = invertBottom
    ? centerAngleRad + totalAngle / 2
    : centerAngleRad - totalAngle / 2;

  for (let i = 0; i < chars.length; i += 1) {
    const angle = invertBottom
      ? startAngle - i * charSpacingRad
      : startAngle + i * charSpacingRad;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.rotate(angle + (invertBottom ? -Math.PI / 2 : Math.PI / 2));
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
}

/**
 * Creates a fast, crisp THREE.CanvasTexture for the Exhibition Caseback ring
 * displaying Swiss manufacture hallmarks, custom collector laser engraving (max 24 chars),
 * unique serial number (CHR-2026-XXXX), and a transparent sapphire center window.
 */
export function createCasebackTexture(
  params: CasebackTextureParams,
): THREE.CanvasTexture {
  const logicalSpan = 480;
  const cx = logicalSpan / 2;
  const cy = logicalSpan / 2;
  const backingDim = params.isSoftware ? 192 : 256;
  const ratio = backingDim / logicalSpan;

  const canvas = document.createElement('canvas');
  canvas.width = backingDim;
  canvas.height = backingDim;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, logicalSpan, logicalSpan);

    const outerR = 231;
    const innerR = 151;

    const ringGrad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    if (params.isDarkMetal) {
      ringGrad.addColorStop(0, '#1e232c');
      ringGrad.addColorStop(0.45, '#2b313e');
      ringGrad.addColorStop(0.85, '#191d25');
      ringGrad.addColorStop(1, '#101319');
    } else {
      ringGrad.addColorStop(0, params.metalHex);
      ringGrad.addColorStop(0.48, '#f0e6d8');
      ringGrad.addColorStop(0.84, params.metalHex);
      ringGrad.addColorStop(1, '#5d5349');
    }

    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = ringGrad;
    ctx.fill();

    // Lightweight satin concentric highlights (6 strokes instead of 42)
    ctx.strokeStyle = params.isDarkMetal
      ? 'rgba(255, 255, 255, 0.05)'
      : 'rgba(15, 12, 10, 0.07)';
    ctx.lineWidth = 1;
    for (let r = innerR + 10; r < outerR - 8; r += 12) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Precision chamfered inner & outer decorative fillets
    ctx.strokeStyle = params.isDarkMetal
      ? 'rgba(212, 163, 115, 0.5)'
      : 'rgba(25, 20, 16, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR + 7, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 8, 0, Math.PI * 2);
    ctx.stroke();

    // 8 machined caseback screw recesses
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const sx = cx + Math.cos(a) * 210;
      const sy = cy + Math.sin(a) * 210;
      ctx.beginPath();
      ctx.arc(sx, sy, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = params.isDarkMetal ? '#11141a' : '#2a2420';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx - 4.2 * Math.cos(a), sy - 4.2 * Math.sin(a));
      ctx.lineTo(sx + 4.2 * Math.cos(a), sy + 4.2 * Math.sin(a));
      ctx.stroke();
    }

    const inkColor = params.isDarkMetal ? '#e6c598' : '#1b1612';
    ctx.fillStyle = inkColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '700 13px "JetBrains Mono", monospace';
    drawArcText(
      ctx,
      'CHRONOS GENEVE  •  HAUTE HORLOGERIE',
      cx,
      cy,
      188,
      -Math.PI / 2,
      0.068,
      false,
    );

    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    drawArcText(
      ctx,
      `${params.calibreCode} • ${params.jewels} JEWELS • ${params.waterResistanceM}M`,
      cx,
      cy,
      169,
      -Math.PI / 2,
      0.064,
      false,
    );

    const cleanEngraving =
      sanitizeEngraving(params.engraving).trim() || 'BESPOKE PIECE UNIQUE';
    ctx.font = '700 14.5px "JetBrains Mono", monospace';
    ctx.fillStyle = params.isDarkMetal ? '#f7deb6' : '#140f0c';
    drawArcText(
      ctx,
      cleanEngraving,
      cx,
      cy,
      190,
      Math.PI / 2,
      0.074,
      true,
    );

    ctx.font = '700 11.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#e11d48';
    drawArcText(
      ctx,
      `NO. ${params.serialNumber} • COSC SWISS`,
      cx,
      cy,
      168,
      Math.PI / 2,
      0.066,
      true,
    );

    // Punch transparent exhibition sapphire opening in the center
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    ctx.strokeStyle = 'rgba(220, 235, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR - 1, 0, Math.PI * 2);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = params.isSoftware ? 1 : 4;
  texture.needsUpdate = true;
  return texture;
}
