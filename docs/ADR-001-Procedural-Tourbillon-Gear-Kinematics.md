# ADR-001: Procedural 3D Tourbillon Gear Kinematics, Witschi Timegrapher Synthesis & Code-Split Architecture

- **Status**: Accepted
- **Date**: 2026-11-28
- **Author**: Truong Van Tinh (Principal Solution Architect, TVT Studio)
- **Scope**: `src/engines/horologyEngine.ts`, `src/engines/timegrapherEngine.ts`, `src/scene/TourbillonStage3D.tsx`, `src/components/WatchmakerTimegrapher.tsx`, `vite.config.ts`

---

## 1. Context & Problem Statement

Luxury haute horlogerie configurators routinely fall into one of two failure modes:
1. **Bloated Static GLB Meshes (30–80 MB)**: High download latency, opaque black-box animations with non-physical gear rotations, and zero coupling between mainspring torque, chronometer error, and visual motion.
2. **Oversimplified 2D Sprites**: Fast initial load, but unable to demonstrate 7-layer exploded calibre anatomy, 360-degree lighting reflections on brushed 18K Rose Gold / Platinum 950 / Forged Carbon NTPT, or live laser-engraved sapphire exhibition casebacks.

In Chronos Horology 3D v2.0, we also introduce a live **Witschi-style Swiss Acoustic Timegrapher Canvas** and an **Interactive 7-Layer Exploded Calibre Inspector** while keeping initial JavaScript payload lean for global mobile & desktop collectors.

---

## 2. Architectural Decision

### 2.1 100% Procedural Three.js Geometry & Pure Mathematical Gear Train Coupling
Instead of shipping external `.glb`/`.hdr` binaries, every mechanical assembly is procedurally synthesized in Three.js (`TourbillonStage3D.tsx`) and driven by a pure, deterministic TypeScript physics kernel (`horologyEngine.ts`):

| Mechanical Element | Period / Ratio | Direction | Mathematical Coupling |
| --- | --- | --- | --- |
| Flying Tourbillon Cage | `60 s / rev` | Clockwise (`-Z`) | `-(t / 60) * 2π` |
| Fourth Wheel | `60 s / rev` | Clockwise (`-Z`) | 1:1 with Tourbillon |
| Third Wheel | `450 s / rev` | Counter-Clockwise (`+Z`) | `7.5:1` reduction |
| Center Wheel (Minute) | `3,600 s / rev` | Clockwise (`-Z`) | `8.0:1` reduction |
| Hour Wheel | `43,200 s / rev` | Clockwise (`-Z`) | `12.0:1` reduction |
| Mainspring Barrel | `21,600 s / rev` | Counter-Clockwise (`+Z`) | + Crown winding boost impulse |
| Balance Wheel & Breguet Hairspring | `4.0 Hz` (28,800 vph) / `5.0 Hz` (36,000 vph) | Sinusoidal | Amplitude scaled by Nivaflex barrel torque curve |

During `60x` and `3600x` time-warp, the gear train accelerates smoothly while the balance wheel remains clamped to real wall-clock oscillation (`4Hz`/`5Hz`) to eliminate visual strobing/aliasing on 60Hz displays.

### 2.2 7-Layer Exploded Calibre Kinematics & Poinçon de Genève Inspector
All 3D scene elements are organized into 7 orthogonal `THREE.Group` strata (`layer0Case` through `layer6Sapphire`) separated along the Z-axis via exponentially damped interpolation (`smoothExplode += (target - smoothExplode) * min(1, dt * 7.5)`). Clicking any of the 7 Calibre Anatomy Plates (`01 Mainplate` .. `07 Sapphire Crystal`) sets the exact architectural separation target (`0.22` .. `1.00`), aligns the technical guide ring onto that layer's Z plane, and surfaces the corresponding Geneva Seal finish specification (Côtes de Genève, 45° Anglage, Grade-5 Titanium Tourbillon Cage mass `0.29g`).

### 2.3 Witschi Acoustic Timegrapher Kinematics & HTML5 Canvas
`timegrapherEngine.ts` isolates all chronometric math from Canvas rendering so it can be deterministically unit-tested in Vitest (and mirrored identically in `.NET 10` `CoscTimegrapherEngine.cs`):
- **Trace Slope**: `effectiveRateSecPerDay` maps directly to left-to-right upward (`+s/d`) or downward (`-s/d`) slope across a `-4.0 / +6.0 s/d` ISO 3159 COSC corridor.
- **Tick/Tock Dual-Line Split**: `beatErrorMs` (`0.0–0.8 ms`) controls exact vertical separation between upper Tick and lower Tock dot streams.
- **3-Peak Acoustic Impulse Oscilloscope**: Synthesizes the classic Swiss lever escapement signature (Unlocking at `0.14`, Pallet Impulse at `0.24`, Escape-Tooth Drop at `0.36`).
- **GPU/CPU Thrift**: Both WebGL and 2D Timegrapher canvases attach `IntersectionObserver` pausing RAF loops when scrolled out of viewport.

### 2.4 Aggressive Bundle Code-Splitting (`React.lazy` + Rollup `manualChunks`)
To eliminate a monolithic entry bundle:
- `TourbillonStage3D`, `WatchmakerTimegrapher`, `ChronometerLab`, `CertificateModal`, and `CheckoutModal` are dynamically imported via `React.lazy`.
- Modals (`CertificateModal`, `CheckoutModal`) and the `qrcode` EMVCo generator are only mounted/fetched on demand when opened.
- `vite.config.ts` isolates `three`, `react`, `qrcode`, and `engines` into dedicated immutable hashed chunks, keeping the initial `index-*.js` entry shell at **~15.8 kB gzipped**.

---

## 3. Consequences & Trade-Offs

- **Pros**: Zero external 3D asset CDN failures; 100% deterministic unit-testable horology physics (`106` Vitest tests + `20` xUnit parity tests); instant initial shell paint under strict CSP (`script-src 'self'`).
- **Trade-offs**: Procedural geometry has lower organic polygon curvature than sculpted ZBrush meshes; mitigated by high-segment `ExtrudeGeometry` bevels, procedural normal/bump maps (Côtes de Genève, Forged Carbon NTPT, Alligator leather grain), and a custom PMREM studio light-box environment map.
