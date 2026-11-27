# CHRONOS HOROLOGY 3D v3.0 — Geneva Haute Horlogerie 3D Tourbillon, Isochronism Mainspring Lab, Collector Auction Valuation & `.NET 10` Crypto Passport Monorepo

[![Live Boutique Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0d2b20?style=flat-square&logo=github)](https://tvt987.github.io/chronos-horology/)
[![Frontend Tests](https://img.shields.io/badge/Vitest-132%20Passed-0f5c3f?style=flat-square)](./src/engines/__tests__)
[![Backend Tests](https://img.shields.io/badge/.NET%2010%20xUnit-34%20Passed-0f5c3f?style=flat-square)](./backend/tests/Chronos.VaultApi.Tests)
[![OpenAPI](https://img.shields.io/badge/OpenAPI-3.1.0-b58931?style=flat-square)](./docs/openapi.yaml)

**Chronos Horology 3D v3.0** is a production-grade full-stack Swiss Haute Horlogerie platform combining a procedural Three.js 3D flying tourbillon calibre simulator, live Witschi acoustic watchmaker timegrapher bench, 72-hour Twin-Barrel Constant-Force Remontoir & MRI anti-magnetic isochronism laboratory, 15-year Phillips/Christie's/Sotheby's secondary auction provenance valuation modeler, and a compiled `.NET 10` cryptographic authenticity passport API.

Engineered with a signature **Geneva Ivory (`#F7F3EB`), Racing Emerald (`#0D2B20`), and 18K Champagne Gold (`#B58931`)** Swiss Maison design system, zero UI emojis, strict Content Security Policy (`script-src 'self'`), lazy code-splitting (`index.js` at `63.04 kB` / `16.25 kB` gzip), and 100% deterministic frontend + backend verification.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend SPA (React 19 + TypeScript + Vite 6 + Three.js)"]
        UI["Geneva Maison Salon Shell<br/>index.js (63.04 kB / 16.25 kB gzip)"]
        Stage["TourbillonStage3D (Lazy)<br/>Procedural 7-Layer WebGL + PMREM"]
        TG["WatchmakerTimegrapher (Lazy)<br/>Witschi Dot-Trace + 3-Peak Scope"]
        Lab["ChronometerLab (Lazy)<br/>ISO 3159 6-Pos COSC Audit"]
        Iso["IsochronismTorqueLab (Lazy)<br/>72h Twin-Barrel Remontoir + 15k Gauss"]
        Auc["AuctionProvenancePanel (Lazy)<br/>15-Yr Phillips/Christie's/Sotheby's Fan"]
        Modals["A4 COSC Certificate & MBBank VietQR<br/>On-Demand Lazy Modals"]
        Engines["Pure Physics & Valuation Engines<br/>horology / timegrapher / isochronism / provenance"]
        UI --> Stage
        UI --> TG
        UI --> Lab
        UI --> Iso
        UI --> Auc
        UI --> Modals
        Stage --> Engines
        TG --> Engines
        Lab --> Engines
        Iso --> Engines
        Auc --> Engines
    end

    subgraph Edge["Docker Edge (Nginx 1.27 Alpine)"]
        NGX["Static Assets (gzip + 1y cache)<br/>Strict CSP + /api/ Reverse Proxy"]
    end

    subgraph Backend[".NET 10 Clean Architecture (backend/Chronos.Vault.sln)"]
        API["Chronos.VaultApi<br/>ASP.NET Core 10 Minimal API (v3.0.0)"]
        Domain["Chronos.Domain<br/>Valuation + COSC + 72h Isochronism + Auction Provenance + HMAC-SHA256"]
        API --> Domain
    end

    subgraph Data["Production Data Tier (Docker Compose)"]
        PG[("PostgreSQL 16<br/>Collector Vault Ledger")]
        RD[("Redis 7<br/>Passport Verification Cache")]
    end

    Client -->|HTTPS| NGX
    NGX -->|/api/v1/*| API
    API -.-> PG
    API -.-> RD
```

---

## Flagship Capabilities (v3.0)

### 1. Frontend Haute Horlogerie Atelier (`src/`)
- **72-Hour Twin-Barrel Isochronism & Anti-Magnetic Shock Lab (`IsochronismTorqueLab.tsx` + `isochronismEngine.ts`)**:
  - Compares **Chronos Twin-Barrel Constant-Force Remontoir** vs **Standard Single Barrel** across `0h -> 72h` power reserve (`N·mm` torque curve, `315° -> 225°` balance wheel amplitude, `s/day` daily rate deviation).
  - Simulates COSC ISO 3159 thermal shock (`8°C / 23°C / 38°C`) and magnetic field exposure (`0 / 1,000 / 15,000 Gauss`) comparing diamagnetic **Silicon Si14** (survives `15,000 G` MRI shock as **`COSC MASTER CERTIFIED`**) vs ferromagnetic **Nivarox-1** (`OUT OF SPEC` under magnetic shock).
  - Renders an interactive **SVG Dual-Axis Amplitude & Rate Drift Chart** with shaded green COSC `-4/+6 s/day` tolerance corridor and live `0h–72h` inspection cursor.
- **Secondary-Market Provenance & 15-Year Auction Appreciation Modeler (`AuctionProvenancePanel.tsx` + `auctionProvenanceEngine.ts`)**:
  - Models secondary hammer projections across **Phillips Geneva**, **Christie's**, and **Sotheby's** over `1–15` years by case metal (*Grade 5 Titanium*, *18K Rose Gold*, *950 Platinum*), numbered edition scarcity (`Edition of 12 / 25 / 50`), Box & Papers completeness (`+12%` full set vs `-10%` missing), and continuous **HMAC-SHA256 Service History (`+18%` provenance premium)**.
  - Renders an interactive **SVG 15-Year Collector Valuation Fan Curve (`P10 Conservative / P50 Median / P90 Trophy Auction`)** plus milestone collector ledger.
- **Procedural 3D Flying Tourbillon Stage (`TourbillonStage3D.tsx`)**: Mathematically coupled 4Hz/5Hz involute gear train (60s Tourbillon, 7.5:1 Third Wheel, 8:1 Center Wheel, 12:1 Hour Wheel, 15-tooth Escape Wheel), 3D Breguet overcoil hairspring, live laser-engraved exhibition sapphire caseback, 7 macro camera presets, 7-layer exploded calibre anatomy inspector, Super-LumiNova Night mode, and 1x/60x/3600x time warp.
- **Witschi Acoustic Timegrapher Canvas (`WatchmakerTimegrapher.tsx`)**: Live 60fps HTML5 Canvas rendering upper (Tick) & lower (Tock) dot-trace streams plus 3-peak Swiss lever impulse oscilloscope with live regulator, beat error, lift angle, and orientation controls.
- **COSC 6-Position Chronometer Lab, Collector Vault, A4 Printable COSC Dossier & Live MBBank VietQR**: Persistent local vault, UTF-8 BOM JSON/CSV dossier export, pure inline SVG QR matrix (zero `innerHTML`), and official EMVCo CRC-16 + live MBBank VietQR settlement modal.

### 2. Compiled & Tested `.NET 10` Collector Vault, Isochronism & Cryptography API (`backend/`)
- **Clean Architecture Solution (`backend/Chronos.Vault.sln`)**:
  - `Chronos.Domain`: Bespoke valuation engine, ISO 3159 6-position COSC & Witschi timegrapher kinematics, **72h Twin-Barrel Isochronism & Magnetic Shock Physics Engine**, **15-Year Auction Provenance Valuation Engine**, and **HMAC-SHA256 Digital Authenticity Passport Signer & Constant-Time Verifier** (`CryptographicOperations.FixedTimeEquals`).
  - `Chronos.VaultApi`: Hardened ASP.NET Core 10 Minimal API (`v3.0.0`, `TreatWarningsAsErrors=true`) exposing:
    - `GET /health`
    - `POST /api/v1/commissions/quote`
    - `POST /api/v1/passports/issue`
    - `POST /api/v1/passports/verify`
    - `POST /api/v1/lab/timegrapher`
    - `POST /api/v1/horology/isochronism`
    - `POST /api/v1/vault/provenance-valuation` *(authoritatively verifies attached HMAC passport to grant or revoke the `+18%` provenance premium)*
  - `Chronos.VaultApi.Tests`: **34 xUnit + `WebApplicationFactory<Program>` integration & domain tests** (`0` warnings, `0` errors).

### 3. Production Infrastructure & Architecture Documentation
- Multi-stage [`Dockerfile`](./Dockerfile) + [`nginx.conf`](./nginx.conf) (Frontend SPA + reverse proxy)
- Multi-stage [`backend/Dockerfile`](./backend/Dockerfile) (`.NET 10` non-root container)
- Full-stack [`docker-compose.yml`](./docker-compose.yml) (`web`, `api`, `postgres:16-alpine`, `redis:7-alpine`)
- Complete OpenAPI 3.1.0 contract (`v3.0.0`): [`docs/openapi.yaml`](./docs/openapi.yaml)
- Architecture Decision Records:
  - [`docs/ADR-001-Procedural-Tourbillon-Gear-Kinematics.md`](./docs/ADR-001-Procedural-Tourbillon-Gear-Kinematics.md)
  - [`docs/ADR-002-HMAC-Serial-Authenticity-Passports.md`](./docs/ADR-002-HMAC-Serial-Authenticity-Passports.md)

---

## Local Development & Docker Execution

### Option A: Full-Stack Docker Compose (Recommended)
```bash
docker compose up --build
```
- **Geneva Boutique Web UI**: `http://localhost:8080`
- **`.NET 10` Vault API**: `http://localhost:5088/health` (and proxied at `http://localhost:8080/api/v1/*`)

### Option B: Run Frontend & `.NET 10` Backend Natively
```bash
# 1. Frontend (Node 22+)
npm ci
npm test          # Runs 132 Vitest unit tests (4 suites)
npm run dev       # Vite dev server at http://localhost:5173
npm run build     # Type-check + code-split production bundle

# 2. Backend (.NET 10 SDK)
dotnet test backend/Chronos.Vault.sln
dotnet run --project backend/src/Chronos.VaultApi
```

---

## Verification & Bundle Benchmark Matrix (v3.0)

| Verification Gate | Command / Target | Result |
| --- | --- | --- |
| **Gate 1 — Frontend Unit Tests** | `npm test` (Vitest 3) | **132 / 132 passed** (4 suites, +26 new v3.0 physics & provenance tests) |
| **Gate 2 — Production Build & Code-Splitting** | `npm run build` (Vite 6 + Rollup `manualChunks`) | **0 errors**; entry `index.js`: **63.04 kB (16.25 kB gzip)** (`< 75 kB`); lazy chunks: `IsochronismTorqueLab` (`26.83 kB`), `AuctionProvenancePanel` (`22.48 kB`), `TourbillonStage3D` (`27.53 kB`), `WatchmakerTimegrapher` (`16.80 kB`), `ChronometerLab` (`12.97 kB`), `three` (`507.95 kB` lazy) |
| **Gate 3 — `.NET 10` Backend Tests** | `dotnet test backend/Chronos.Vault.sln` (.NET 10) | **34 / 34 passed**, **0 warnings**, **0 errors** (+14 new isochronism & cryptographic provenance integration tests) |
| **Gate 4 — Playwright Headless E2E QA** | `1440x900` Desktop & `390x844` Mobile (`vite preview`) | **0 console errors**, **0 page errors**, **0 failed requests**, **0px horizontal overflow**; Geneva Ivory `#F7F3EB` intact; 15,000 G magnetic shock passes Silicon (`+1.25 s/d`, `COSC MASTER CERTIFIED`) and fails Nivarox (`+29.30 s/d`, `OUT OF SPEC`); Auction Provenance edition/metal/HMAC toggles update 15-year SVG curve live (`1.18x` exact HMAC premium) |
| **Security Posture** | Strict CSP + Security Headers + Crypto | `script-src 'self'`, `Referrer-Policy: strict-origin-when-cross-origin`, zero UI emojis, zero custom cursors, zero `dangerouslySetInnerHTML`/`innerHTML`/`eval`, constant-time HMAC-SHA256 verification |
