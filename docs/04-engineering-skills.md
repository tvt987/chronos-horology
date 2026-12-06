# 04 — Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

Bảng tổng hợp các năng lực **Solution Architect & Senior/Master Full-Stack / 3D Graphics Engineer** được chứng minh trực tiếp qua từng module thực thi trong `chronos-horology`.  
*A concrete skills matrix mapping Solution Architect and Senior/Master engineering competencies directly to verified modules, algorithms, and quality gates inside `chronos-horology`.*

---

## 1. Kiến Trúc Hệ Thống & Thiết Kế Doanh Nghiệp / Solution & Full-Stack Architecture

| Kỹ Năng / Competency | Minh Chứng Thực Tế Trong Dự Án / Concrete Artifact | Giá Trị Kỹ Thuật / Architectural Impact |
| --- | --- | --- |
| **Clean Architecture (`.NET 10`)** | Tách biệt `Chronos.Domain` (pure models & domain engines) khỏi `Chronos.VaultApi` (ASP.NET Core 10 Minimal API + DI container) | Dễ kiểm thử độc lập, biên dịch sạch với `TreatWarningsAsErrors=true` |
| **Cross-Stack Physics Parity** | Bộ kiểm thử `src/engines/__tests__/goldenVectorsParity.test.ts` đối chiếu đầu ra TypeScript với C# `.NET 10` | Đảm bảo 0 sai lệch số học giữa trải nghiệm client và báo giá/chứng nhận server |
| **API Contract & ADR Discipline** | `docs/openapi.yaml` (OpenAPI 3.1.0), `docs/ADR-001-Procedural-Tourbillon-Gear-Kinematics.md`, `docs/ADR-002-HMAC-Serial-Authenticity-Passports.md` | Chuẩn hóa giao tiếp tích hợp hệ thống và lưu trữ quyết định kiến trúc dài hạn |
| **Containerized Edge & Data Topology** | Multi-stage `Dockerfile`, `backend/Dockerfile` (non-root), `nginx.conf`, `docker-compose.yml` (`web`, `api`, `postgres:16`, `redis:7`) | Khởi chạy toàn bộ stack 1 lệnh với healthcheck phụ thuộc chặt chẽ |
| **State Machine & Choreography Design** | `atelierActivityDirector.ts` (4 pha Living World) & Flyback Chronograph FSM (`IDLE / RUNNING / STOPPED`) | Trạng thái bất biến (immutable transitions), dễ dự đoán, 100% unit-tested |

---

## 2. Đồ Họa 3D, Hình Học Tính Toán & Shaders / 3D Graphics, Math & GLSL

| Kỹ Năng / Competency | Minh Chứng Thực Tế Trong Dự Án / Concrete Artifact | Chi Tiết Thuật Toán / Mathematical Craft |
| --- | --- | --- |
| **Procedural 3D CAD Synthesis** | `tourbillonSceneBuilder.ts` (bánh răng thân khai, vành bát giác 8 mặt, kim Dauphine, lồng Tourbillon, dây tóc Breguet) | Không phụ thuộc file `.glb` nặng; toàn bộ hình học sinh toán học ngay tại client |
| **Custom GLSL Shader Engineering** | 5 shader viết tay trong `horologyShaders.ts`: *Côtes de Genève*, *Double-AR Sapphire*, *Super-LumiNova BGW9*, *Magnetic Flux*, *Salon Cove* | Tạo hiệu ứng vật lý quang học cao cấp với chi phí GPU thấp hơn PBR truyền thống |
| **Geometry Batching & UV Normalization** | `mergeCompatibleGeometries()` + `normalizePlanarBoxUVs()` + `THREE.InstancedMesh` (vít cầu máy, đường chỉ dây da, vòng dẫn hướng) | Khử hoàn toàn lỗi kéo giãn UV trên `ExtrudeGeometry`/`LatheGeometry` và giảm mạnh draw calls |
| **Zero-Allocation Analytical 2-Bone IK** | `solveTwoBoneArm()` trong `livingWatchmakerActor.ts` dùng định lý cosin + pole-vector projection với vector/quaternion cấp phát sẵn | Nghệ nhân Maître Horloger điều khiển tua vít & núm Witschi mượt mà, 0 rác bộ nhớ GC |
| **Direct-Manipulation 3D Raycasting** | `TourbillonStage3D.tsx` (state machine kéo `orbit / crown / pusher-top / pusher-bottom / magnet`, bỏ qua raycast khi đang kéo, throttle hover `55ms`) | Phản hồi xúc giác tức thì với độ trễ con trỏ tối thiểu và không gọi `getBoundingClientRect()` trong `pointermove` |
| **Synthetic Studio IBL / PMREM** | `watchEnvironment.ts` (`PMREMGenerator.fromScene`) dựng hộp softbox & dark flags ảo | Phản chiếu kim loại vàng hồng 18K, bạch kim 950 và carbon rèn chân thực không cần tải file HDRI lớn |

---

## 3. Mô Phỏng Vật Lý, Định Lượng & Âm Thanh DSP / Physics, Quantitative Modeling & DSP

- **Động học bánh răng đồng bộ & chống răng cưa thời gian (`horologyEngine.ts`):** Mô hình hóa chính xác tỷ số truyền Thụy Sĩ (`60s / 450s / 3600s / 43200s`, bánh thoát 15 răng) và tách đồng hồ dao động bánh lắc khỏi hệ số Time Warp `60x / 3600x`.
- **Cơ học mô-men dây cót & đẳng thời 72 giờ (`isochronismEngine.ts`):** Đường cong mô-men từng đoạn (*piecewise*) cho *Single Barrel* (vọt áp overbank khi đầy cót + sụt đuôi dưới 22%) so với *Twin-Barrel Constant-Force Remontoir* giữ vùng phẳng `0.945–0.985` qua 63 giờ.
- **Vật lý từ trường & kiểm định ISO 3159 (`watchmakerBenchEngine.ts` + `timegrapherEngine.ts`):** Suy giảm lưỡng cực nghịch đảo lập phương `1 / (r + r0)^3`, hàm mức độ nhiễm từ logarit trên ngưỡng `800 G`, và bao hình 3 xung Gaussian của bộ thoát đòn bẩy Thụy Sĩ (`0.14 / 0.24 / 0.36`).
- **Mô hình định giá tài sản sưu tầm 15 năm (`auctionProvenanceEngine.ts`):** Chuyển động hình học log-normal tạo dải phân vị `P10 / P50 / P90` theo độ biến động kim loại, hệ số khan hiếm phiên bản (`12 / 25 / 50`), nhà đấu giá và hệ số xác thực phả hệ.
- **Tổng hợp âm thanh vật lý WebAudio (`aetherAnechoicFoley.ts`):** Mạch 9-node tái sử dụng hoàn toàn (`0 AudioNode allocations`), sinh nhiễu hồng (pink noise) bằng PRNG xorshift tất định, khóa kênh chống đè xung và bảo vệ `AudioParam` bằng `clampFinite()`.

---

## 4. Kỹ Thuật Hiệu Năng Frontend & React 19 / Performance & React Concurrency

- **Kiến trúc tải siêu nhẹ T=0:** `React.lazy` + `Suspense` kết hợp cấu hình `manualChunks` và `modulePreload.resolveDependencies` trong `vite.config.ts`, hoãn mount toàn bộ cụm `WorkbenchDeep` sang `requestIdleCallback` và `280ms` sau khi cuộn lắng xuống.
- **React 19 Concurrent Primitives:** Dùng `startTransition` cho chuyển pha Living World, kéo thanh Exploded và đổi tab phòng Lab; dùng `useDeferredValue` trong `EngravingPlateControl` kết hợp debounce `150ms` vẽ lại `casebackTexture` để gõ chữ khắc laser không hề khựng WebGL.
- **Kỹ nghệ WebGL chống nghẽn (Anti-Lag Engineering):** Cơ chế `ClientPerfTelemetryGuard` đo khung hình vòng tròn bỏ qua giai đoạn warmup, cập nhật DOM trực tiếp qua `ref`, đồng bộ WebGL2 `fenceSync`, tạm dừng GPU khi cuộn trang (`220ms`), khi ẩn tab và khi mở bất kỳ hộp thoại hay trình đọc tài liệu nào (`tvt:pause-bg-webgl`).
- **Hỗ trợ tiếp cận & giảm chuyển động (`studioMotion.ts`):** Lắng nghe `prefers-reduced-motion` để khóa tư thế tĩnh mượt mà và đảm bảo bảng màu Light/Dark đều đạt độ tương phản cao.

---

## 5. Bảo Mật, Mật Mã Học & Chuẩn Thanh Toán / Security, Cryptography & FinTech

- **Mật mã học xác thực (`Chronos.Domain`):** Ký và xác minh Hộ chiếu số bằng **HMAC-SHA256** với so sánh thời gian hằng số (`CryptographicOperations.FixedTimeEquals`) chống tấn công suy đoán theo thời gian phản hồi.
- **Chuẩn thanh toán liên ngân hàng Việt Nam (`vietQr.ts`):** Dựng chuỗi EMVCo TLV chuẩn **NAPAS 247 / VietQR** (`A000000727`, `QRIBFTTA`, mã tiền tệ `704`), tính mã kiểm lỗi **ISO/IEC 13239 CRC-16/CCITT-FALSE** (`poly 0x1021, init 0xFFFF`) và xuất ma trận thuần inline SVG.
- **Phòng thủ XSS & CSP nghiêm ngặt:** Toàn bộ ứng dụng — kể cả trình đọc Markdown 4 tài liệu — dựng bằng React JSX thuần, không một dòng `dangerouslySetInnerHTML`, `innerHTML` hay `eval`, tuân thủ tuyệt đối `script-src 'self'`.
- **Xuất dữ liệu lưu trữ chuẩn doanh nghiệp:** Xuất file JSON và CSV gắn tiền tố **UTF-8 BOM (`\uFEFF`)** giúp Excel trên Windows mở tiếng Việt không bao giờ lỗi font.

---

## 6. Kỷ Luật Kiểm Thử, Visual QA & CI/CD / Testing Rigor & DevOps

| Cổng Chất Lượng / Quality Gate | Công Cụ & Phạm Vi / Tooling & Coverage | Tiêu Chuẩn Nghiệm Thu / Acceptance Criteria |
| --- | --- | --- |
| **Frontend Unit Tests** | Vitest 3 (`10 suites`: physics, COSC, isochronism, provenance, QR, foley, director, motion, parity, docs) | 100% pass, 0 flaky timers, kiểm tra cấm emoji & cấm thẻ HTML thô |
| **Backend Integration Tests** | `.NET 10` xUnit + `WebApplicationFactory<Program>` (`34 tests`) | 100% pass ở cấu hình `Release --warnaserror` |
| **Type Safety & Bundle Gate** | `tsc -b && vite build` | `0` lỗi TypeScript strict, kiểm soát kích thước từng lazy chunk |
| **Headless Playwright Visual QA** | Chromium SwiftShader tại `1440x900` Desktop & `390x844` Mobile | `0` console/page errors, `0px` horizontal overflow, kiểm duyệt ảnh chụp trực quan bằng mắt (`Zero-Proxy Verification`) |
| **Automated CI/CD Pipeline** | `.github/workflows/ci-and-deploy.yml` | Chạy song song Node 22 + `.NET 10`, tạo SPA `404.html` fallback và deploy GitHub Pages tự động |
