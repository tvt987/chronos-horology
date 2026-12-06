# 01 — Tổng Quan Dự Án / Project Overview: CHRONOS HOROLOGY 3D

**Maison:** CHRONOS GENÈVE — Interactive Geneva Master Watchmaker 3D Workbench & Cryptographic Vault Platform  
**Author / Solution Architect:** Truong Van Tinh (`tvt987`)  
**Repository Scope:** Full-Stack Monorepo (React 19 + Three.js WebGL 2 + `.NET 10` Clean Architecture Vault API + Docker/Nginx Edge)

---

## 1. Bài Toán Thực Tế / Real-World Domain Problem

### Tiếng Việt
Ngành chế tác đồng hồ cơ cao cấp Thụy Sĩ (*Haute Horlogerie*) đối mặt với bốn khoảng trống kỹ thuật nghiêm trọng trong kỷ nguyên số:
1. **Khoảng cách trải nghiệm cấu hình bespoke:** Khách hàng thượng lưu đặt chế tác đồng hồ Flying Tourbillon trị giá hàng tỷ đồng thường chỉ được xem ảnh render tĩnh 2D, không thể tự lên cót bằng núm vặn, bấm nút Flyback Chronograph hay tách 7 lớp bộ máy để quan sát vân *Côtes de Genève* và cầu Tourbillon 0.29g đang dao động ở tần số 4 Hz / 5 Hz.
2. **Độ mờ về vật lý đo lường cơ học (Chronometry & Isochronism):** Rất ít nền tảng minh họa trực quan ảnh hưởng của mô-men dây cót Nivaflex (ổ cót đơn vs ổ cót kép *Constant-Force Remontoir* trong 72 giờ), sai số tư thế trọng lực 6 vị trí chuẩn ISO 3159 COSC, hay sự khác biệt sống còn giữa dây tóc **Nivarox Steel** (nhiễm từ và loạn nhịp ở > 800 Gauss) và **Silicon Spiromax / Si14** (kháng từ chuẩn METAS tới 15,000 Gauss).
3. **Rủi ro hàng giả và định giá thị trường thứ cấp:** Tại các phiên đấu giá Phillips Geneva, Christie's và Sotheby's, chênh lệch giá búa giữa một chiếc đồng hồ có đầy đủ Box & Papers cùng phả hệ bảo dưỡng xác thực mật mã so với máy thiếu chứng từ có thể vượt 30%.
4. **Rào cản hiệu năng đồ họa 3D trên trình duyệt phổ thông:** Các cảnh WebGL trang sức/đồng hồ thông thường dùng nhiều `PointLight` và tải toàn bộ bundle ngay T=0 gây giật lag nặng trên laptop tích hợp hoặc trình kết xuất phần mềm SwiftShader.

### English
Swiss *Haute Horlogerie* maisons face four real-world technical and commercial gaps when bringing grand-complication mechanical watchmaking online:
1. **Static Bespoke Clienteling:** Collectors commissioning multi-billion-VND / six-figure-USD flying tourbillons typically interact with flat 2D renders rather than a tactile horologist workbench where they can physically wind the 3H fluted crown, actuate 2H/4H flyback pushers, drag a 10x optical loupe, and explode all 7 movement plates.
2. **Opaque Mechanical Chronometry:** Few digital tools couple real horological physics — 72-hour Nivaflex barrel torque curves (Single Barrel vs Twin-Barrel Constant-Force Remontoir), ISO 3159 6-position COSC thermal/gravitational audits, and 15,000 Gauss MRI magnetic shock comparing ferromagnetic Nivarox steel against diamagnetic Silicon Spiromax (`Si14`).
3. **Counterfeit Exposure & Secondary Valuation Uncertainty:** At Phillips Geneva, Christie's, and Sotheby's, verified provenance and continuous authenticated service records drive substantial hammer premiums yet remain trapped in paper dossiers.
4. **Browser WebGL Performance Cliffs:** Naive 3D luxury configurators abuse `PointLight` instances and ship monolithic bundles at T=0, collapsing frame pacing on integrated GPUs and headless SwiftShader environments.

---

## 2. Mục Tiêu Hệ Thống / System Goals

| Trục Mục Tiêu / Pillar | Yêu Cầu Kiến Trúc / Architectural Target | Hiện Thực Hóa Trong Codebase / Codebase Implementation |
| --- | --- | --- |
| **Tactile 3D Workbench** | Tương tác trực tiếp 3D (raycast) kết hợp đồ họa Poinçon de Genève | `TourbillonStage3D.tsx`, `tourbillonSceneBuilder.ts`, 5 custom GLSL shaders |
| **Wave 18 Living World** | Nghệ nhân *Maître Horloger* 3D thao tác có chủ đích theo 4 pha đo kiểm | `livingWatchmakerActor.ts` (2-bone IK) + `atelierActivityDirector.ts` |
| **Deterministic Physics** | Khớp toán học 100% giữa Frontend TypeScript và Backend `.NET 10` | `horologyEngine.ts`, `isochronismEngine.ts`, `goldenVectorsParity.test.ts` |
| **Cryptographic Provenance** | Hộ chiếu số HMAC-SHA256 chống giả mạo, gắn trực tiếp định giá đấu giá | `PassportCryptoService` (`FixedTimeEquals`) + `AuctionProvenanceEngine` |
| **60 FPS & Zero-Lag UX** | 0 `PointLight`, SwiftShader adaptive pacing, deferred below-fold labs | `ClientPerfTelemetryGuard`, WebGL2 `fenceSync`, `tvt:pause-bg-webgl` |
| **Zero-Trust Security** | Strict CSP (`script-src 'self'`), zero `innerHTML`, zero UI emojis | `index.html`, `nginx.conf`, pure React JSX SVG QR & Docs Reader |

---

## 3. Các Năng Lực Cốt Lõi / Flagship Capabilities

### 3.1 Bộ Sưu Tập 3 Calibre & Cấu Hình Bespoke (Bespoke Atelier Configurator)
- **3 Bộ Máy In-House (`src/data/horologyCatalog.ts`):**
  - **`CAL. CHR-T01` (Chronos Tourbillon T-01):** Flying Tourbillon 60 giây, 28,800 vph (`4.0 Hz`), 72 giờ trữ cót, 42 chân kính, 312 chi tiết, vỏ 41.0 mm x 10.8 mm, giá khởi điểm `2.480.000.000 VND`.
  - **`CAL. CHR-R02` (Chronos Split-Seconds Rattrapante):** Bấm giờ kép High-Beat 36,000 vph (`5.0 Hz`), hai bánh xe cột, neo Silicon, 65 giờ trữ cót, 48 chân kính, 396 chi tiết, giá khởi điểm `3.150.000.000 VND`.
  - **`CAL. CHR-P03` (Chronos Perpetual Skeleton):** Lịch vạn niên lộ cơ kết hợp Flying Tourbillon hai ổ cót, 28,800 vph (`4.0 Hz`), 80 giờ trữ cót, 51 chân kính, 448 chi tiết, giá khởi điểm `3.690.000.000 VND`.
- **Vật Liệu & Hoàn Thiện Trực Tiếp Trên 3D:** 4 chất liệu vỏ (`18K Rose Gold 5N`, `Grade-5 Brushed Titanium`, `Forged Carbon NTPT`, `Platinum 950`), 4 mặt số lộ cơ (`Obsidian Openworked`, `Côtes de Genève Ruthenium`, `Guilloché Midnight Blue`, `Champagne Gold Skeleton`), 4 loại dây đeo, cùng **khắc laser đáy sapphire thời gian thực** (tối đa 24 ký tự đã chuẩn hóa an toàn + số sê-ri `CHR-2026-XXXX`).

### 3.2 Wave 18 Living World — Maître Horloger & Bàn Chế Tác Geneva
Khác với các showroom 3D vô hồn, sân khấu WebGL tích hợp **Thế Giới Sống (Living World)** với nghệ nhân **Maître Horloger** ngồi phía sau bàn chế tác gỗ óc chó Châu Âu và da bê Racing Emerald:
- **Điêu khắc nhân vật & Động học ngược 2 khớp (Analytical 2-Bone IK):** Đeo kính gọng vàng 18K gắn kính lúp đồng 10x có khớp lật, áo choàng trắng ngà atelier, ghi-lê xanh navy và cà vạt lụa xanh ngọc.
- **Tay phải thao tác dụng cụ Bergeon:** Cầm tua vít vi mô bằng đồng/thép và nhíp chống từ đầu ruby đưa chính xác sát cầu Tourbillon khi chỉnh nhịp (`Regulate Beat`).
- **Tay trái điều chỉnh máy đo Witschi 3D:** Giữ núm xoay hiệu chuẩn bằng đồng trên máy đo âm học Witschi OLED đặt ngay trên mặt bàn (màn hình cập nhật CanvasTexture theo sự kiện đổi pha, tốn 0% CPU mỗi khung hình).
- **4 Pha Diễn Hoạt Chuyên Nghiệp (`atelierActivityDirector.ts`):** `Loupe Inspect` (+0.8 s/d) -> `Regulate Beat` (+0.2 s/d) -> `Gauss Shield` (+0.3 s/d) -> `Geneva Seal` (+0.1 s/d), tự động xoay vòng mỗi `8.5s` hoặc chọn thủ công.

### 3.3 Tổ Hợp Đo Kiểm Horology Chuyên Sâu (Metrology & Valuation Suite)
- **Tương tác 3D trực tiếp:** Vặn núm 3H lên cót (`+3.5h/vòng`), bấm nút 2H/4H *Flyback Retour-en-Vol*, kéo kính lúp quang học 10x (`2.6x` mẫu đệm đồng bộ), thử nghiệm nam châm chữ U NdFeB `15,000 Gauss` kèm màn hình Mini Witschi trực tiếp.
- **5 Phòng Thí Nghiệm Chuyên Sâu (`WorkbenchDeep.tsx`):**
  1. **Witschi Acoustic Timegrapher:** Đồ thị chấm Tick/Tock 60 FPS + dao động ký 3 đỉnh bộ thoát đòn bẩy Thụy Sĩ (Unlocking `0.14`, Pallet Impulse `0.24`, Escape Drop `0.36`).
  2. **COSC ISO 3159 Chronometer Lab:** Kiểm định 6 tư thế (`DU`, `DD`, `CD`, `CL`, `CU`, `CR`) và buồng nhiệt `8°C / 23°C / 38°C`.
  3. **72h Twin-Barrel Isochronism & Anti-Magnetic Lab:** So sánh trực tiếp ổ cót kép *Constant-Force Remontoir* vs ổ cót đơn và kiểm tra sốc từ `0 / 1,000 / 15,000 Gauss`.
  4. **15-Year Auction Provenance Modeler:** Mô phỏng biên độ giá đấu giá `P10 / P50 / P90` qua Phillips Geneva, Christie's và Sotheby's với mức thưởng `+18%` khi xác thực lịch sử bảo dưỡng HMAC-SHA256.
  5. **Collector Vault, Chứng Nhận COSC A4 & Thanh Toán VietQR:** Lưu tối đa 20 cấu hình cục bộ, xuất hồ sơ JSON/CSV chuẩn UTF-8 BOM, in chứng nhận COSC khổ A4 và tạo mã QR EMVCo CRC-16 MBBank VietQR (thuần inline SVG).

---

## 4. Giá Trị Kinh Doanh & Kỹ Thuật / Business & Engineering ROI

- **Tăng Tỷ Lệ Chốt Đơn Bespoke (High-Ticket Clienteling):** Biến bảng thông số khô khan thành bàn chế tác tương tác có âm thanh bộ thoát 4Hz/5Hz tổng hợp vật lý, rút ngắn chu kỳ tư vấn tại boutique từ nhiều tuần xuống một phiên trải nghiệm trực tiếp.
- **Chứng Minh Kỹ Thuật Không Giả Lập Mờ (Zero-Proxy Technical Credibility):** Mọi phép tính vật lý đều chạy qua pure domain engines có 187+ unit test Frontend và 34 integration test `.NET 10` Backend khớp vector vàng (`goldenVectorsParity.test.ts`).
- **Sẵn Sàng Thương Mại Hóa Doanh Nghiệp (Commercial White-Label Ready):** Hỗ trợ gói bản quyền doanh nghiệp (`26.900.000 VND`), đặt cọc phân bổ bộ sưu tập (`50.000.000 VND`), hạ tầng Docker Compose + Nginx + PostgreSQL 16 + Redis 7 và đặc tả OpenAPI 3.1.0 đầy đủ.
