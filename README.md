# CHRONOS HOROLOGY 3D v2.0 — Geneva Haute Horlogerie Full-Stack `.NET 10` Monorepo

[![Live Boutique Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0d2b20?style=flat-square&logo=github)](https://tvt987.github.io/chronos-horology/)
[![Frontend Tests](https://img.shields.io/badge/Vitest-106%20Passed-0f5c3f?style=flat-square)](./src/engines/__tests__)
[![Backend Tests](https://img.shields.io/badge/.NET%2010%20xUnit-20%20Passed-0f5c3f?style=flat-square)](./backend/tests/Chronos.VaultApi.Tests)
[![OpenAPI](https://img.shields.io/badge/OpenAPI-3.1.0-b58931?style=flat-square)](./docs/openapi.yaml)

**Chronos Horology 3D v2.0** is a production-grade full-stack Swiss Haute Horlogerie 3D mechanical tourbillon simulator, acoustic watchmaker timegrapher bench, ISO 3159 COSC physics laboratory, and `.NET 10` cryptographic collector vault.

Engineered with a bespoke **Geneva Ivory (`#F7F3EB`), Racing Emerald (`#0D2B20`), and 18K Champagne Gold (`#B58931`)** Swiss Maison design system, zero UI emojis, strict Content Security Policy (`script-src 'self'`), and 100% deterministic unit & integration test coverage across frontend and backend.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend SPA (React 19 + TypeScript + Vite 6 + Three.js)"]
        UI["Geneva Maison Salon Shell<br/>index.js (~15.8 kB gzip)"]
        Stage["TourbillonStage3D (Lazy)<br/>Procedural 7-Layer WebGL + PMREM"]
        TG["WatchmakerTimegrapher (Lazy)<br/>Witschi Dot-Trace + 3-Peak Scope"]
        Lab["ChronometerLab (Lazy)<br/>ISO 3159 COSC + 72h Barrel Curve"]
        Modals["A4 COSC Certificate & VietQR<br/>On-Demand Lazy Modals"]
        Engines["Pure Physics & Boutique Engines<br/>horologyEngine / timegrapherEngine"]
        UI --> Stage
        UI --> TG
        UI --> Lab
        UI --> Modals
        Stage --> Engines
        TG --> Engines
        Lab --> Engines
    end

    subgraph Edge["Docker Edge (Nginx 1.27 Alpine)"]
        NGX["Static Assets (gzip + 1y cache)<br/>Strict CSP + /api/ Reverse Proxy"]
    end

    subgraph Backend[".NET 10 Clean Architecture (Chronos.Vault.sln)"]
        API["Chronos.VaultApi<br/>ASP.NET Core 10 Minimal API"]
        Domain["Chronos.Domain<br/>Valuation + COSC + HMAC-SHA256"]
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

## Flagship Capabilities (v2.0)

### 1. Frontend Haute Horlogerie Atelier (`src/`)
- **Procedural 3D Flying Tourbillon Stage (`TourbillonStage3D.tsx`)**: Mathematically coupled 4Hz/5Hz involute gear train (60s Tourbillon, 7.5:1 Third Wheel, 8:1 Center Wheel, 12:1 Hour Wheel, 15-tooth Escape Wheel), 3D Breguet overcoil hairspring, live laser-engraved exhibition sapphire caseback, 7 macro camera presets, Super-LumiNova Night mode, and 1x/60x/3600x time warp.
- **Interactive 7-Layer Exploded Calibre Anatomy Inspector**: Clickable plates (`01 Mainplate` through `07 Sapphire Crystal`) smoothly drive the 3D Z-axis exploded separation and display Geneva Seal (Poincon de Geneve) metallurgy & finishing specs (Cotes de Geneve, 45° hand anglage, synthetic ruby jewels, `0.29g` Grade-5 Titanium Tourbillon Cage).
- **Witschi Acoustic Timegrapher Canvas (`WatchmakerTimegrapher.tsx` + `timegrapherEngine.ts`)**: Live 60fps HTML5 Canvas rendering upper (Tick) & lower (Tock) dot-trace streams plus a 3-peak Swiss lever acoustic impulse oscilloscope. Live sliders for **Hairspring Regulator Index (`-15` to `+15 s/d`)**, **Beat Error (`0.0` to `0.8 ms`)**, **Lift Angle (`48°–55°`)**, and **Position (`DU / CD / 6H`)** update slope, amplitude (`240°–315°`), Web Audio beat asymmetry, and **ISO 3159 COSC Pass/Fail (`-4.0 / +6.0 s/d`)** in real time.
- **COSC 6-Position Chronometer & 72-Hour Barrel Torque Lab (`ChronometerLab.tsx`)**: Interactive Nivaflex mainspring torque discharge curve, crown winding impulse (`+12h`), thermal chambers (`8°C / 23°C / 38°C`), and split-lap tachymeter chronograph telemetry.
- **Collector Vault, A4 Printable COSC Dossier & Live MBBank VietQR**: Persistent local vault, UTF-8 BOM JSON/CSV dossier export, pure inline SVG QR matrix (zero `innerHTML`), and official EMVCo CRC-16 + live VietQR settlement modal.
- **Bilingual EN / VI & Dual Salon Themes**: Full English/Vietnamese dictionary with Geneva Ivory (`light`) default and Nocturne Pine-Obsidian (`dark`) toggle.

### 2. Compiled & Tested `.NET 10` Collector Vault & Cryptography API (`backend/`)
- **Clean Architecture Solution (`backend/Chronos.Vault.sln`)**:
  - `Chronos.Domain`: Bespoke valuation engine, ISO 3159 6-position COSC & Witschi timegrapher kinematics, and **HMAC-SHA256 Digital Authenticity Passport Signer & Constant-Time Verifier** (`CryptographicOperations.FixedTimeEquals`).
  - `Chronos.VaultApi`: Hardened ASP.NET Core 10 Minimal API exposing:
    - `GET /health`
    - `POST /api/v1/commissions/quote`
    - `POST /api/v1/passports/issue`
    - `POST /api/v1/passports/verify`
    - `POST /api/v1/lab/timegrapher`
  - `Chronos.VaultApi.Tests`: **20 xUnit + `WebApplicationFactory<Program>` tests** verifying valuation math, COSC threshold pass/fail boundaries, passport issuance, and cryptographic tamper rejection.

### 3. Production Infrastructure & Architecture Documentation
- Multi-stage [`Dockerfile`](./Dockerfile) + [`nginx.conf`](./nginx.conf) (Frontend SPA + reverse proxy)
- Multi-stage [`backend/Dockerfile`](./backend/Dockerfile) (`.NET 10` non-root container)
- Full-stack [`docker-compose.yml`](./docker-compose.yml) (`web`, `api`, `postgres:16-alpine`, `redis:7-alpine`)
- Complete OpenAPI 3.1 contract: [`docs/openapi.yaml`](./docs/openapi.yaml)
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
npm test          # Runs 106 Vitest unit tests
npm run dev       # Vite dev server at http://localhost:5173
npm run build     # Type-check + code-split production bundle

# 2. Backend (.NET 10 SDK)
dotnet test backend/Chronos.Vault.sln
dotnet run --project backend/src/Chronos.VaultApi
```

---

## Verification & Bundle Benchmark Matrix

| Verification Gate | Command / Target | Result |
| --- | --- | --- |
| **Frontend Unit Tests** | `npm test` (Vitest 3) | **106 / 106 passed** (3 suites) |
| **Backend Integration & Unit Tests** | `dotnet test backend/Chronos.Vault.sln` (.NET 10.0.401) | **20 / 20 passed**, 0 warnings, 0 errors |
| **Production Build & Code-Splitting** | `npm run build` (Vite 6 + Rollup `manualChunks`) | Entry `index.js`: **60.7 kB (15.8 kB gzip)**; `engines.js`: **25.1 kB (9.7 kB gzip)**; lazy chunks for `TourbillonStage3D`, `WatchmakerTimegrapher`, `ChronometerLab`, `CertificateModal`, `CheckoutModal`, `three`, `qrcode` |
| **Playwright Headless E2E QA** | `1440x900` Desktop & `390x844` Mobile | **0 console errors**, **0 page errors**, **0 failed requests**, **0px horizontal overflow**, all v2.0 interactive controls verified live |
| **Security Posture** | CSP + Security Headers + Crypto | Strict `script-src 'self'`, zero `dangerouslySetInnerHTML`/`innerHTML`/`eval`, constant-time HMAC-SHA256 verification |
