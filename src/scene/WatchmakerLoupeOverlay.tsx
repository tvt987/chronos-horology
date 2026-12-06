import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BENCH_PHYSICS,
  computeLoupeSampleRect,
} from '../engines/watchmakerBenchEngine';
import type { ProjectedAnchor2D } from './TourbillonStage3D';

interface WatchmakerLoupeOverlayProps {
  active: boolean;
  webglCanvas: HTMLCanvasElement | null;
  stageElement: HTMLDivElement | null;
  initialAnchor: ProjectedAnchor2D | null;
  frequencyVph: number;
  frequencyHz: number;
  amplitudeDeg: number;
  lumeNight: boolean;
  daylightSalon?: boolean;
  isMagnetized: boolean;
  registerPostRenderHook?: (fn: (() => void) | null) => void;
}

export function WatchmakerLoupeOverlay({
  active,
  webglCanvas,
  stageElement,
  initialAnchor,
  frequencyVph,
  frequencyHz,
  amplitudeDeg,
  lumeNight,
  daylightSalon = false,
  isMagnetized,
  registerPostRenderHook,
}: WatchmakerLoupeOverlayProps) {
  const lensCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => ({
    x: initialAnchor?.x ?? 380,
    y: initialAnchor?.y ?? 330,
  }));
  const [dragging, setDragging] = useState(false);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const dragStageSizeRef = useRef<{ left: number; top: number; width: number; height: number }>({
    left: 0,
    top: 0,
    width: 760,
    height: 560,
  });
  const posRef = useRef(pos);
  posRef.current = pos;

  useEffect(() => {
    if (!active) return;
    const stageW = stageElement?.clientWidth || 760;
    const stageH = stageElement?.clientHeight || 560;
    const targetX = initialAnchor ? initialAnchor.x : stageW * 0.5;
    const targetY = initialAnchor ? initialAnchor.y : stageH * 0.61;
    const r = stageW < 640 ? 78 : 104;
    setPos({
      x: Math.max(r + 8, Math.min(stageW - r - 8, targetX)),
      y: Math.max(r + 8, Math.min(stageH - r - 28, targetY)),
    });
  }, [active, stageElement]); // eslint-disable-line react-hooks/exhaustive-deps

  const drawLensSynchronously = useCallback(() => {
    const lensCanvas = lensCanvasRef.current;
    if (!lensCanvas || !webglCanvas || !stageElement) return;
    if (webglCanvas.width === 0 || webglCanvas.height === 0) return;

    const stageW = stageElement.clientWidth || 760;
    const stageH = stageElement.clientHeight || 560;
    const diameterCss = stageW < 640 ? 152 : 204;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const pixelSize = Math.round(diameterCss * dpr);

    if (lensCanvas.width !== pixelSize || lensCanvas.height !== pixelSize) {
      lensCanvas.width = pixelSize;
      lensCanvas.height = pixelSize;
    }

    const ctx = lensCanvas.getContext('2d');
    if (!ctx) return;

    const cx = pixelSize / 2;
    const cy = pixelSize / 2;
    const rad = pixelSize / 2;

    ctx.save();
    ctx.clearRect(0, 0, pixelSize, pixelSize);

    ctx.beginPath();
    ctx.arc(cx, cy, rad - 1, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    // Backing behind sampled WebGL pixels
    const bgGrad = ctx.createRadialGradient(cx, cy * 0.9, rad * 0.08, cx, cy, rad);
    if (lumeNight) {
      bgGrad.addColorStop(0, '#091b2e');
      bgGrad.addColorStop(0.65, '#040b14');
      bgGrad.addColorStop(1, '#020408');
    } else if (daylightSalon) {
      bgGrad.addColorStop(0, '#f4ecdc');
      bgGrad.addColorStop(0.65, '#ddd0ba');
      bgGrad.addColorStop(1, '#b8a487');
    } else {
      bgGrad.addColorStop(0, '#184b38');
      bgGrad.addColorStop(0.62, '#0d2b20');
      bgGrad.addColorStop(1, '#06150f');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, pixelSize, pixelSize);

    // Synchronous 2.6x optical sample directly after renderer.render() (Rule 10 preserveDrawingBuffer: false safe!)
    const rect = computeLoupeSampleRect({
      centerXCss: posRef.current.x,
      centerYCss: posRef.current.y,
      stageWidthCss: stageW,
      stageHeightCss: stageH,
      canvasWidthPx: webglCanvas.width,
      canvasHeightPx: webglCanvas.height,
      loupeDiameterCss: diameterCss,
      magnification: BENCH_PHYSICS.loupeMagnification,
    });

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    try {
      ctx.drawImage(
        webglCanvas,
        rect.sx,
        rect.sy,
        rect.sw,
        rect.sh,
        0,
        0,
        pixelSize,
        pixelSize,
      );
    } catch {
      // Ignore transient WebGL context state
    }

    const vignette = ctx.createRadialGradient(cx, cy, rad * 0.56, cx, cy, rad);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(0.82, 'rgba(5, 16, 12, 0.20)');
    vignette.addColorStop(0.95, 'rgba(216, 178, 99, 0.16)');
    vignette.addColorStop(1, 'rgba(4, 12, 9, 0.60)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, pixelSize, pixelSize);

    const sheen = ctx.createLinearGradient(0, 0, pixelSize * 0.65, pixelSize * 0.65);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.20)');
    sheen.addColorStop(0.28, 'rgba(186, 230, 253, 0.08)');
    sheen.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.ellipse(
      cx - rad * 0.24,
      cy - rad * 0.28,
      rad * 0.58,
      rad * 0.34,
      -Math.PI / 5,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    const accentColor = isMagnetized
      ? 'rgba(251, 113, 133, 0.78)'
      : 'rgba(232, 201, 126, 0.68)';
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(1, dpr * 0.9);

    const innerGap = rad * 0.24;
    const outerArm = rad * 0.78;
    ctx.beginPath();
    ctx.moveTo(cx - outerArm, cy);
    ctx.lineTo(cx - innerGap, cy);
    ctx.moveTo(cx + innerGap, cy);
    ctx.lineTo(cx + outerArm, cy);
    ctx.moveTo(cx, cy - outerArm);
    ctx.lineTo(cx, cy - innerGap);
    ctx.moveTo(cx, cy + innerGap);
    ctx.lineTo(cx, cy + outerArm);
    ctx.stroke();

    for (let t = -3; t <= 3; t += 1) {
      if (t === 0) continue;
      const tx = cx + t * rad * 0.16;
      const tickH = Math.abs(t) === 2 ? 5.5 * dpr : 3.2 * dpr;
      ctx.beginPath();
      ctx.moveTo(tx, cy - tickH);
      ctx.lineTo(tx, cy + tickH);
      ctx.stroke();
    }

    ctx.save();
    ctx.setLineDash([4 * dpr, 4 * dpr]);
    ctx.strokeStyle = isMagnetized
      ? 'rgba(251, 113, 133, 0.5)'
      : 'rgba(232, 201, 126, 0.42)';
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(232, 201, 126, 0.45)';
    ctx.lineWidth = Math.max(1, dpr * 0.8);
    for (let deg = 0; deg < 360; deg += 15) {
      const a = (deg * Math.PI) / 180;
      const major = deg % 90 === 0;
      const r0 = rad - (major ? 10 : 6) * dpr;
      const r1 = rad - 2 * dpr;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }

    ctx.restore();
  }, [webglCanvas, stageElement, lumeNight, daylightSalon, isMagnetized]);

  useEffect(() => {
    if (!active || !registerPostRenderHook) {
      registerPostRenderHook?.(null);
      return;
    }
    registerPostRenderHook(drawLensSynchronously);
    return () => {
      registerPostRenderHook(null);
    };
  }, [active, registerPostRenderHook, drawLensSynchronously]);

  if (!active) return null;

  const isCompact = (stageElement?.clientWidth || 760) < 640;
  const diameter = isCompact ? 152 : 204;
  const radius = diameter / 2;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const stageRect = stageElement?.getBoundingClientRect();
    if (!stageRect) return;
    dragStageSizeRef.current = {
      left: stageRect.left,
      top: stageRect.top,
      width: stageRect.width,
      height: stageRect.height,
    };
    setDragging(true);
    dragOffsetRef.current = {
      dx: e.clientX - stageRect.left - pos.x,
      dy: e.clientY - stageRect.top - pos.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    const stageRect = dragStageSizeRef.current;
    const rawX = e.clientX - stageRect.left - dragOffsetRef.current.dx;
    const rawY = e.clientY - stageRect.top - dragOffsetRef.current.dy;
    const nextX = Math.round(Math.max(radius * 0.55, Math.min(stageRect.width - radius * 0.55, rawX)));
    const nextY = Math.round(Math.max(radius * 0.55, Math.min(stageRect.height - radius * 0.65, rawY)));
    if (nextX === posRef.current.x && nextY === posRef.current.y) return;
    setPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    setDragging(false);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  return (
    <div
      data-testid="watchmaker-loupe-lens"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{
        left: `${pos.x - radius}px`,
        top: `${pos.y - radius}px`,
        width: `${diameter}px`,
        height: `${diameter}px`,
      }}
      className={`absolute z-30 select-none touch-none ${
        dragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      role="region"
      aria-label="Draggable 10x Master Watchmaker Optical Loupe"
    >
      <div
        className="relative h-full w-full rounded-full p-[6px] shadow-[0_22px_50px_rgba(0,0,0,0.72),0_0_0_1px_rgba(216,178,99,0.75)]"
        style={{
          background:
            'conic-gradient(from 25deg, #8c661b, #e8c97e, #a87f2d, #f7e3ad, #7a5815, #d8b263, #8c661b)',
        }}
      >
        <div className="relative h-full w-full overflow-hidden rounded-full border-[2.5px] border-[#0a1410] bg-[#06150f] shadow-[inset_0_4px_14px_rgba(0,0,0,0.85)]">
          <canvas
            ref={lensCanvasRef}
            className="block h-full w-full rounded-full"
          />
        </div>
      </div>

      {/* Zero (Rule 11): crisp opaque architectural plaque */}
      <div className="pointer-events-none absolute -bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#d8b263]/80 bg-[#061811]/95 px-2.5 py-0.5 font-mono-tech text-[9.5px] font-semibold tracking-wider text-[#f7f3eb] shadow-lg">
        <span className="text-[#e8c97e]">10&times; APO</span>
        <span className="text-[#b58931]">&bull;</span>
        <span>
          {frequencyVph.toLocaleString('en-US')} VPH / {frequencyHz.toFixed(1)} Hz
        </span>
        <span className="hidden text-[#b58931] sm:inline">&bull;</span>
        <span
          className={`hidden sm:inline ${
            isMagnetized ? 'text-[#fb7185]' : 'text-[#6ee7b7]'
          }`}
        >
          {amplitudeDeg.toFixed(0)}&deg;
        </span>
      </div>
    </div>
  );
}

export default WatchmakerLoupeOverlay;
