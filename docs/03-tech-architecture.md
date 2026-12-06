# 03 — Công Nghệ Bên Trong / Tech Stack & System Architecture

Tài liệu phân tích chính xác ngăn xếp công nghệ, kiến trúc phân tầng, hệ thống shader GLSL, chiến lược chống giật lag 60 FPS / SwiftShader và hàng rào bảo mật OWASP trong codebase `chronos-horology`.  
*This specification documents the exact technology stack, modular architecture, custom GLSL pipeline, 60 FPS hardware & SwiftShader performance strategy, and OWASP security hardening implemented in `chronos-horology`.*

---

## 1. Ngăn Xếp Công Nghệ Chính Xác / Exact Technology Stack

### Frontend SPA (`package.json`)
| Thành Phần / Layer | Công Nghệ / Package | Phiên Bản / Version | Vai Trò Trong Hệ Thống / Role |
| --- | --- | --- | --- |
| UI Runtime | `react` & `react-dom` | `^19.2.0` | Concurrent rendering (`startTransition`, `useDeferredValue`, `lazy`, `Suspense`) |
| Language | `typescript` | `^5.8.3` | Strict mode (`ES2022`, `noUnusedLocals`, `noUnusedParameters`, `isolatedModules`) |
| 3D / WebGL Engine | `three` & `@types/three` | `^0.174.0` | Procedural 3D Tourbillon rig, PMREM HDRI, 5 custom GLSL shaders, 2-bone IK actor |
| Build & Bundler | `vite` & `@vitejs/plugin-react` | `^6.3.5` / `^4.4.1` | Manual Rollup code-splitting (`manualChunks`), `?raw` doc imports, `modulePreload` filter |
| Styling System | `tailwindcss` & `@tailwindcss/vite` | `^4.1.4` | CSS variable theme tokens (`Geneva Ivory` light & `Nocturne Salon` dark) |
| Offline QR Matrix | `qrcode` | `^1.5.4` | Synchronous pure-React SVG QR generation (zero `innerHTML`, zero runtime network calls) |
| Unit Test Runner | `vitest` | `^3.1.2` | Deterministic pure-engine verification (187+ tests across physics, QR, foley, director, docs) |

### Backend API & Infrastructure (`backend/` + Docker)
| Thành Phần / Layer | Công Nghệ / Artifact | Phiên Bản / Config | Vai Trò Trong Hệ Thống / Role |
| --- | --- | --- | --- |
| API Runtime | ASP.NET Core Minimal API (`Chronos.VaultApi`) | `.NET 10.0` (`net10.0`, v3.0.0) | Hardened REST endpoints, `TreatWarningsAsErrors=true`, `Nullable=enable` |
| Domain Core | Class Library (`Chronos.Domain`) | `.NET 10.0` | Bespoke valuation, ISO 3159 COSC, 72h Isochronism, Auction Provenance, HMAC-SHA256 |
| Backend Tests | xUnit + `WebApplicationFactory<Program>` | `Chronos.VaultApi.Tests` | 34 compiled domain & HTTP integration tests (`--warnaserror`) |
| Edge Web Proxy | Nginx Alpine (`nginx.conf`) | `nginx` + gzip + 1y cache | Serves static SPA, enforces Strict CSP, reverse-proxies `/api/` -> `api:8080` |
| Production Data | `docker-compose.yml` | `postgres:16-alpine`, `redis:7-alpine` | Collector Vault relational ledger & AOF verification cache |
| CI / CD | GitHub Actions (`ci-and-deploy.yml`) | Node 22 + `.NET 10.0.x` | Runs Vitest, `dotnet test -c Release --warnaserror`, Vite build, GitHub Pages deploy |

---

## 2. Kiến Trúc Mô-Đun / Modular Codebase Architecture

```text
chronos-horology/
|-- index.html                          # Strict CSP meta, Referrer-Policy, inline SVG favicon
|-- vite.config.ts                      # 6 isolated Rollup manualChunks + modulePreload filter
|-- nginx.conf / Dockerfile             # Hardened production edge server & multi-stage build
|-- docker-compose.yml                  # web + api (.NET 10) + postgres:16 + redis:7
|-- docs/                               # 01..04 Dossier + openapi.yaml (3.1.0) + ADR-001/002
|-- src/
|   |-- App.tsx                         # Lean Geneva Maison salon shell & state coordinator
|   |-- scene/
|   |   |-- TourbillonStage3D.tsx       # Persistent single WebGLRenderer, raycast, fenceSync, pacing
|   |   |-- WatchmakerStageWorkbench.tsx# Stage HUD plaques, Living World phase bar, loupe & magnet host
|   |   |-- tourbillonSceneBuilder.ts   # Procedural involute gears, 7-layer rig, instanced hardware
|   |   |-- livingWatchmakerActor.ts    # Wave 18 Maître Horloger 3D + 2-bone analytical IK + Witschi 3D
|   |   |-- horologyShaders.ts          # 5 custom GLSL ShaderMaterials + mergeCompatibleGeometries
|   |   |-- genevaSalonBench3D.ts       # Procedural European walnut & racing-emerald calfskin bench
|   |   |-- magnetLab3D.ts              # 3D NdFeB horseshoe magnet + animated flux ribbons
|   |   |-- watchEnvironment.ts         # Synthetic studio HDRI via PMREMGenerator.fromScene
|   |   |-- casebackTexture.ts          # Debounced 150ms CanvasTexture for live laser engraving
|   |   |-- WatchmakerLoupeOverlay.tsx  # Synchronous postRenderHook 2.6x optical magnifier
|   |   |-- MiniWitschiOscilloscope.tsx # Floating live 15k Gauss acoustic dot-trace canvas
|   |-- engines/
|   |   |-- horologyEngine.ts           # Coupled gear train, time-warp clamp, ISO 3159 COSC 6-pos
|   |   |-- watchmakerBenchEngine.ts    # Crown wind, Flyback FSM, inverse-cube dipole magnet physics
|   |   |-- atelierActivityDirector.ts  # 4-phase Living World choreography state machine & pose lerp
|   |   |-- timegrapherEngine.ts        # Witschi dot-trace, 3-peak Gaussian lever impulse, 7-layer catalog
|   |   |-- isochronismEngine.ts        # 72h Twin-Barrel Remontoir vs Single Barrel + 15k G MRI shock
|   |   |-- auctionProvenanceEngine.ts  # 15-yr Phillips/Christie's/Sotheby's P10/P50/P90 log-normal model
|   |   |-- boutiqueEngine.ts           # Pricing, engraving sanitizer, Collector Vault, UTF-8 BOM CSV/JSON
|   |   |-- vietQr.ts                   # EMVCo TLV + ISO/IEC 13239 CRC-16/CCITT-FALSE + QR matrix
|   |   |-- escapementSynth.ts          # Escapement frequency & beat-error controller
|   |-- audio/
|   |   |-- aetherAnechoicFoley.ts      # Pooled 9-node WebAudio physical foley engine (0 alloc/tick)
|   |-- components/
|   |   |-- WorkbenchDeep.tsx           # Deferred post-T=0 consolidated lab suite container
|   |   |-- WatchmakerTimegrapher.tsx   # 60 FPS Canvas Witschi trace & 3-peak oscilloscope
|   |   |-- ChronometerLab.tsx          # ISO 3159 6-position audit & thermal chamber UI
|   |   |-- IsochronismTorqueLab.tsx    # Dual-axis SVG torque/amplitude/rate corridor lab
|   |   |-- AuctionProvenancePanel.tsx  # Interactive 15-year SVG collector valuation fan chart
|   |   |-- CalibreSpecsSection.tsx     # Technical comparison matrix & Collector Vault manager
|   |   |-- CertificateModal.tsx        # Printable A4 COSC Authenticity Certificate (lazy)
|   |   |-- CheckoutModal.tsx           # MBBank VietQR settlement modal (lazy)
|   |   |-- ProjectDocsDrawer.tsx       # Pure-JSX interactive 4-tab technical dossier reader (lazy)
|   |-- utils/
|       |-- clientPerfTelemetryGuard.ts # Zero-rAF-setState direct-DOM FPS ring buffer (Rule 14)
|       |-- studioMotion.ts             # Delta clamping, exponential damping, reduced-motion, shortcuts
|-- backend/
    |-- src/Chronos.Domain/             # Pure C# domain physics, valuation & HMAC-SHA256 signer
    |-- src/Chronos.VaultApi/           # ASP.NET Core 10 Minimal API (7 endpoints + security headers)
    |-- tests/Chronos.VaultApi.Tests/   # 34 xUnit & WebApplicationFactory integration tests
```

---

## 3. Pipeline Đồ Họa WebGL, 5 Custom GLSL Shaders & Động Học Thực / Rendering & Physics Engines

### 3.1 Năm Custom GLSL Shaders (`src/scene/horologyShaders.ts`)
1. **`CotesDeGeneveGuillocheGLSL`:** Mô phỏng vân chải dọc *Côtes de Genève* kết hợp vòng *Clous de Paris* hướng tâm ở cầu máy ngoài bằng nhiễu pháp tuyến giới hạn (`clamp(relief, -0.20, 0.20)`), loại bỏ hoàn toàn seam UV nhờ hệ tọa độ phẳng chuẩn hóa (`normalizePlanarBoxUVs`).
2. **`SapphireCrystalARGLSL`:** Kính sapphire vòm chống lóa hai mặt (Double-AR) với hiệu ứng giao thoa Fresnel xanh lam sang tím ở góc nghiêng; độ mờ alpha được khống chế chặt `0.025..0.42` để tầm nhìn xuyên mặt số luôn sắc nét (`Hero LOS >= 80%`).
3. **`SuperLumiNovaNightGLSL`:** Chuyển đổi mượt giữa sắc tố gốm ban ngày và lân quang BGW9 xanh ngọc ban đêm với xung nhịp vi mô.
4. **`MagneticFieldFluxGLSL`:** Các dải từ trường lưỡng cực cộng sáng (`AdditiveBlending`) dịch chuyển gói sóng tỷ lệ với `fluxGauss`, chuyển từ xanh cyan kháng từ sang đỏ cảnh báo khi dây tóc Nivarox bị nhiễm từ.
5. **`GenevaSalonCoveGLSL`:** Mái vòm kiến trúc salon Geneva 34 đơn vị với gân vữa tường tinh tế, tự động phối màu theo 4 chế độ khí quyển (`salon`, `daylight`, `lume`, `nocturne`).

### 3.2 Nghệ Nhân 3D Maître Horloger & Giải IK Không Cấp Phát Bộ Nhớ (`livingWatchmakerActor.ts`)
- Toàn bộ hình học tĩnh (áo choàng, ghế da, kính gọng vàng, cụm dụng cụ Bergeon, máy Witschi, đèn bàn) được hợp nhất bằng `mergeCompatibleGeometries` để giữ số draw call tối thiểu.
- Bộ giải **Analytical 2-Bone IK (`solveTwoBoneArm`)** dùng hoàn toàn các đối tượng `THREE.Vector3`, `THREE.Quaternion`, `THREE.Matrix4` cấp phát sẵn ngoài vòng lặp (`zero GC allocations per frame`).
- Màn hình OLED của máy Witschi 3D chỉ gọi `renderWitschiScreenCanvas` và đặt `witschiTex.needsUpdate = true` **duy nhất khi pha `AtelierPhaseId` thay đổi**.

### 3.3 Động Cơ Vật Lý Chính Xác & Âm Thanh Pooled 9-Node
- **Tỷ số truyền bánh răng chuẩn Thụy Sĩ (`horologyEngine.ts`):** Tourbillon & Fourth Wheel `60s/vòng`, Third Wheel `450s/vòng` (`7.5:1` ngược chiều), Center Wheel `3600s/vòng` (`8:1`), Hour Wheel `43200s/vòng` (`12:1`), Escape Wheel `15 răng`. Dưới chế độ Time Warp `60x / 3600x`, chỉ bánh răng tăng tốc còn bánh lắc & dây tóc giữ đúng `4.0 / 5.0 Hz`.
- **Từ trường lưỡng cực (`watchmakerBenchEngine.ts`):** `B(r) = 15,000 * ((0.5 + 1.4) / (r + 1.4))^3` — đạt `15,000 G` tại `0.5 cm`, vượt ngưỡng nhiễm từ Nivarox `800 G` tại `~3.6 cm`.
- **WebAudio Foley (`aetherAnechoicFoley.ts`):** Đúng 9 `AudioNode` được tạo một lần duy nhất khi có cử chỉ người dùng; mọi tham số âm học đi qua `clampFinite()` chống `NaN/Infinity`, có `muteEpoch` chống race condition bất đồng bộ và khóa kênh một lần để tiếng cót/nút bấm không bị ghi đè.

---

## 4. Chiến Lược 60 FPS, Chống Lag SwiftShader & 0 PointLights / Performance Strategy

| Cơ Chế Tối Ưu / Optimization | Thông Số Thực Tế Trong Code / Exact Implementation | Tác Dụng / Impact |
| --- | --- | --- |
| **ZERO `PointLight` Policy** | Chỉ dùng 1 `HemisphereLight` + 3 `DirectionalLight` (chỉ `keyLight` đổ bóng); đèn bàn & màn hình dùng `emissive` + additive cone/halo | Tránh tính toán bóng lập phương 6 mặt và shader phân nhánh đắt đỏ |
| **Static Shadow Bake** | `renderer.shadowMap.autoUpdate = false`, `512px BasicShadowMap` (SwiftShader) / `1024px PCFSoftShadowMap` (GPU), debounced rebake `180ms` | Giảm ~40% thời gian kết xuất mỗi khung hình trên CPU rasterizer |
| **GPU Classifier & Adaptive DPR** | `probeGpuProfile()` phân loại Software (`maxDpr 0.85`), Integrated (`1.25`), Discrete (`1.5`) + bậc hạ DPR `[1.5, 1.25, 1.0, 0.85]` khi khung hình > 24ms | Tự động giữ mượt 60 FPS trên GPU thật và tránh nghẽn fill-rate |
| **SwiftShader Strict Pacing** | `paceTimerId` cố định `>= 130ms` sau 2 frame warmup ngay cả khi hover/drag; tắt `antialias` trên software renderer | Ngăn hàng đợi lệnh trình duyệt bị bão hòa trong QA headless |
| **WebGL2 `fenceSync` & Scroll Yield** | `gl2.fenceSync` kiểm tra `clientWaitSync` non-blocking (hoãn tối đa 2 rAF) + tạm bỏ qua render WebGL trong `220ms` khi người dùng đang cuộn trang | Cuộn trang đạt độ mượt tuyệt đối, không drop frame main-thread |
| **0% Background GPU Bus** | `IntersectionObserver` + `visibilitychange` + CustomEvent `tvt:pause-bg-webgl` (kích hoạt khi mở Certificate, Checkout hoặc Project Docs Drawer) | Tiêu thụ `0%` GPU khi sân khấu ngoài khung nhìn hoặc đang đọc tài liệu |
| **Zero rAF `setState`** | `ClientPerfTelemetryGuard` cập nhật trực tiếp `fpsTextRef.current.textContent` theo stride 2; công bố `window.__TVT_STAGE_METRICS__` | Loại bỏ 100% re-render React không cần thiết trong vòng lặp đồ họa |
| **Rollup Code-Splitting** | 6 chunks tách biệt: `react`, `three-stage`, `workbench-deep`, `workbench-labs`, `modals-qr`, `project-docs`; `WorkbenchDeep` nạp sau T=0 qua `requestIdleCallback` + `280ms` scroll settle | Giữ gói tải đầu nhẹ, rút ngắn TTI và FCP rõ rệt |

---

## 5. Kiến Trúc Backend `.NET 10` & Bảo Mật OWASP / Backend API & OWASP Security

### 5.1 Các Endpoint REST (`backend/src/Chronos.VaultApi/Program.cs`)
- `GET /health` — Trạng thái dịch vụ, phiên bản `.NET 10` runtime và số lượng hộ chiếu đã phát hành.
- `POST /api/v1/commissions/quote` — Tính báo giá bespoke VND/USD, phí khắc laser và tiền cọc.
- `POST /api/v1/passports/issue` — Ký phát hành Hộ chiếu số HMAC-SHA256 và ghi sổ cái `IPassportVaultLedger`.
- `POST /api/v1/passports/verify` — Kiểm chứng chữ ký bằng phép so sánh thời gian hằng số (`CryptographicOperations.FixedTimeEquals`) chống timing attack.
- `POST /api/v1/lab/timegrapher` — Đánh giá thông số máy đo Witschi phía server.
- `POST /api/v1/horology/isochronism` — Mô phỏng 72h Twin-Barrel Remontoir và sốc từ 15k Gauss.
- `POST /api/v1/vault/provenance-valuation` — Tự động xác thực hộ chiếu HMAC đính kèm để quyết định cấp hoặc thu hồi mức thưởng đấu giá `+18%`.

### 5.2 Phòng Thủ Bảo Mật OWASP (Security Posture)
- **Strict Content Security Policy (`index.html` & `nginx.conf`):**
  ```http
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'self';
  ```
- **HTTP Hardening Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(), microphone=(), camera=()`, CORS giới hạn nguồn gốc rõ ràng (`ChronosSalonPolicy`).
- **Zero-XSS Rendering:** Tuyệt đối không dùng `dangerouslySetInnerHTML`, `innerHTML`, `eval` hay `new Function` — bao gồm cả bộ dựng mã QR (`QrSvg.tsx`) và bộ phân tích Markdown (`ProjectDocsDrawer.tsx`). Chuỗi khắc laser và nội dung chuyển khoản VietQR đều được làm sạch bằng regex whitelist (`sanitizeEngraving`, `sanitizeTransferMemo`).
