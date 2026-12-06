# 02 — Hướng Dẫn Sử Dụng / Interactive User Guide

Tài liệu này hướng dẫn từng bước cách vận hành toàn bộ bàn chế tác 3D **CHRONOS GENÈVE**, điều khiển nghệ nhân **Maître Horloger**, thao tác vật lý trực tiếp trên đồng hồ và sử dụng 5 phòng thí nghiệm đo lường chuyên sâu.  
*This guide provides a complete interactive walkthrough of the 3D Geneva Master Watchmaker workbench, Living World choreography phases, mechanical complications, and metrology laboratories.*

---

## 1. Thanh Điều Hướng & Tiện Ích Toàn Cục / Masthead & Global Controls

Thanh masthead cố định phía trên (`h-[46px]`) tập trung toàn bộ công cụ thiết yếu:
- **Liên kết khu vực (Desktop `xl+`):** Chuyển nhanh tới *Atelier*, *Timegrapher*, *Chronometer*, *Isochronism*, *Provenance*, *Specs*, và *Vault (số lượng bản lưu)*.
- **Âm thanh bộ thoát (`Sound On/Off`):** Bật/tắt bộ tổng hợp âm thanh WebAudio vật lý 9-node (`EscapementSynth`, mặc định tắt để tôn trọng trình duyệt). Âm thanh phát nhịp 3 đỉnh đúng tần số `4.0 Hz` (`28,800 vph`) hoặc `5.0 Hz` (`36,000 vph`), đồng thời phát tiếng cót bánh răng khi vặn núm 3H và tiếng lẫy bánh xe cột khi bấm nút Chronograph.
- **Tiền tệ (`VND / USD`) & Ngôn ngữ (`EN / VI`):** Chuyển đổi tức thì định giá theo tỷ giá `25,300 VND/USD` và giao diện song ngữ Anh/Việt.
- **Tài liệu kỹ thuật (`Docs`):** Mở ngăn đọc 4 tài liệu kiến trúc ngay trong ứng dụng (tự động tạm dừng WebGL nền qua `tvt:pause-bg-webgl` để tiết kiệm 100% GPU).
- **Bảng màu Salon (`Light / Dark`):** Chuyển đổi giữa **Geneva Ivory** (`#F7F3EB`) ban ngày và **Nocturne Salon** (`#08120E`) ban đêm.
- **Phím tắt nhanh (`?`):** Hiển thị bảng phím tắt toàn cục:

| Phím / Key | Chức Năng / Action |
| --- | --- |
| `1` – `7` | Chuyển nhanh 7 góc máy 3D (*Hero, Tourbillon, Crown, Caseback, Exploded, Lume, Flatlay*) |
| `Space` | Tạm dừng / Tiếp tục chuyển động bộ máy và diễn hoạt nghệ nhân |
| `R` | Đặt lại góc máy về Hero, thu gọn chế độ tách lớp và tắt Lab từ trường |
| `L` | Đảo nhanh ngôn ngữ Tiếng Anh (`EN`) / Tiếng Việt (`VI`) |
| `?` | Bật / Tắt thẻ chú thích phím tắt góc dưới phải |
| `Esc` | Đóng hộp thoại Chứng nhận, VietQR, Phím tắt hoặc Trình đọc Tài liệu |

---

## 2. Điều Khiển Sân Khấu 3D & Tương Tác Trực Tiếp / 3D Workbench & Direct Manipulation

### 2.1 Xoay Góc Nhìn & Thu Phóng (Orbit & Zoom)
1. **Xoay đồng hồ (Orbit):** Kéo chuột trên vùng trống quanh đồng hồ để xoay tự do (đồng thời tạo góc nghiêng trọng lực `0°–90°` ảnh hưởng trực tiếp tới biên độ dao động trên Timegrapher).
2. **Thu phóng (Zoom):** Giữ `Ctrl` (hoặc `Cmd` / `Alt`) + cuộn chuột, hoặc bấm nút `−` / `+` ở cụm HUD góc trên trái (`0.68x` đến `1.42x`). Cuộn chuột bình thường luôn cuộn trang mượt mà không bị kẹt.

### 2.2 Lên Cót Trực Tiếp Bằng Núm Vặn 3H (3H Fluted Crown Winding)
- Di chuột lên **núm vặn khía rãnh vị trí 3 giờ** (`3H CROWN`): con trỏ đổi sang `ns-resize` kèm nhãn mức trữ cót hiện tại.
- **Click nhanh** để lên 1 vòng cót (`+3.5 giờ`), hoặc **kéo dọc lên/xuống** liên tục để xoay núm 3D theo tay, hoặc bấm nút **`Wind` / `Lên Cót`** trên HUD.
- Quan sát trực tiếp: cuộn dây cót Nivaflex trong ổ cót co chặt lại, thanh năng lượng `PR` tăng lên tới mức tối đa của calibre (`65h / 72h / 80h`), và biên độ bánh lắc tăng dần lên mức chuẩn `298°–315°`.

### 2.3 Bấm Giờ Flyback Chronograph Bằng Nút 2H & 4H (Working 2H/4H Pushers)
1. **Nút 2H (Start / Stop):** Click trực tiếp nút bấm 3D góc 2 giờ hoặc nút **`2H Start`** trên bảng Flyback Chrono ở góc dưới trái. Piston 3D thụt vào, bánh xe cột (*Column Wheel*) xoay 1 nấc `45°`, trạng thái chuyển `IDLE -> RUNNING -> STOPPED`.
2. **Nút 4H (Authentic Geneva Flyback / *Retour-en-Vol*):**
   - **Khi đang chạy (`RUNNING`):** Click nút 4H hoặc **`4H Flyback`** sẽ lập tức lưu chặng vừa đo vào bộ nhớ vòng (*Lap Memory*, kèm tính tốc độ Tachymeter `km/h` nếu thời gian nằm trong `7.2s–60s`), bật kim về `00:00.0` và **chạy lại ngay tức thì không cần dừng**.
   - **Khi đang dừng (`STOPPED`):** Click nút 4H sẽ đưa đồng hồ bấm giờ về `00:00.0` và trạng thái `IDLE`.
3. **Ghi vòng tách (`Split Lap`):** Bấm nút cờ để lưu các mốc trung gian trong bảng lịch sử vòng đo.

### 2.4 Kính Lúp Quang Học 10x Kéo Thả (Draggable 10x Optical Loupe)
- Bấm nút **`Loupe 10×`** ở thanh công cụ góc trên phải sân khấu.
- Một thấu kính viền đồng có vạch đo quang học xuất hiện ngay trên cầu Tourbillon, lấy mẫu trực tiếp từ khung hình WebGL (`2.6x` optical crop đồng bộ sau `renderer.render()`).
- **Kéo thả kính lúp** bằng chuột hoặc cảm ứng đi khắp mặt số, cầu Tourbillon 60 giây, chân kính ruby hoặc các lớp bánh răng đang tách.

### 2.5 Chế Độ Ánh Sáng & Tua Thời Gian (Lighting Modes & Time Warp)
- **`Daylight Salon` / `Salon Ngày`:** Chuyển vòm ánh sáng sang phòng trưng bày Geneva ban ngày sáng ấm, làm nổi bật các mặt vát kim loại 45°.
- **`Lume Night` / `Dạ Quang`:** Tắt đèn salon, kích hoạt shader **Super-LumiNova BGW9** phát quang xanh ngọc trên bộ kim Dauphine, cọc số và ánh phản quang hồng ngọc.
- **Time Warp (`1x` / `60x` / `3600x`):** Tăng tốc hệ bánh răng truyền động, kim giờ/phút và lồng Tourbillon lên 60 lần hoặc 3600 lần trong khi vẫn **ghìm bánh lắc và dây tóc ở đúng 4 Hz / 5 Hz thời gian thực** để tránh hiện tượng răng cưa quang học (aliasing).

---

## 3. Diễn Hoạt Thế Giới Sống — Nghệ Nhân Maître Horloger (Wave 18 Activity Bar)

Ngay bên dưới khung kính 3D là thanh **`MAÎTRE HORLOGER`** điều phối 4 pha kiểm định thực tế của nghệ nhân Geneva. Mặc định chế độ **`Auto`** tự động chuyển pha sau mỗi `8.5 giây`; bấm trực tiếp bất kỳ nút pha nào để khóa nghệ nhân tại pha đó và quan sát cận cảnh:

| Pha / Phase | Nhãn VI | Tỷ Lệ Witschi | Hành Động 3D Của Maître Horloger & Hiệu Ứng Sân Khấu |
| --- | --- | --- | --- |
| **1. `Loupe Inspect`** | Soi Kính Lúp | `+0.8 s/d` | Nghệ nhân nghiêng người, gập kính lúp đồng 10x xuống mắt phải soi độ rơ cầu Tourbillon và ngựa hồng ngọc. Màn hình Witschi 3D hiển thị dòng chấm kép Tick/Tock (`LOUPE 10x AUDIT`, `298 deg`, `0.1ms`). |
| **2. `Regulate Beat`** | Chỉnh Nhịp Cân Bằng | `+0.2 s/d` | Tay phải vươn tua vít Bergeon và nhíp đầu ruby áp sát cầu cân bằng với vòng tia sáng xanh ngọc nhấp nháy theo tần số 4Hz/5Hz; tay trái chỉnh núm đồng máy Witschi; vòng nhịp kép xanh/vàng đồng bộ quanh Tourbillon (`COSC REGULATED`, `306 deg`, `0.0ms`). |
| **3. `Gauss Shield`** | Thử Kháng Từ | `+0.3 s/d` | Nghệ nhân nhấc nhẹ kính lúp, xoay đầu quan sát máy Witschi; 3 vòng từ trường sapphire xoay ngược chiều bao bọc bộ máy kiểm chứng khả năng kháng từ dây tóc Silicon Spiromax (`15,000 G IMMUNE`). |
| **4. `Geneva Seal`** | Chứng Nhận Poinçon | `+0.1 s/d` | Nghệ nhân gập hẳn kính lúp lên trán, ngẩng người thanh lịch nâng tay ký duyệt; hào quang vàng champagne 18K cùng 12 vạch giờ xoay quanh đồng hồ xác nhận chuẩn *Poinçon de Genève* (`GENEVA SEAL PASS`). |

---

## 4. Phòng Thí Nghiệm Kháng Từ 15,000 Gauss & Mini Witschi / Magnet Lab Walkthrough

1. Bấm **`Magnet Lab`** / **`Lab Từ Trường`** trên góc trên phải sân khấu 3D.
2. **Nam châm chữ U Neodymium (NdFeB)** xuất hiện bên trái đồng hồ cùng các dải từ thông lưỡng cực phát sáng (`MagneticFieldFluxGLSL`), đồng thời bảng **Mini Witschi Oscilloscope** hiện bên phải.
3. **Kéo trực tiếp nam châm 3D sang trái/phải** (hoặc trượt thanh khoảng cách `0.5 cm – 15.0 cm`) để theo dõi mật độ từ thông theo định luật lưỡng cực nghịch đảo lập phương đạt đỉnh `15,000 G` tại `0.5 cm`.
4. **Chuyển đổi hợp kim dây tóc ngay trong bảng Mini Witschi:**
   - Chọn **`Nivarox Steel`**: Khi từ thông vượt ngưỡng `800 G` (dưới ~3.6 cm), dây tóc dính vòng màu đỏ crimson, bánh lắc giật loạn xạ, đồ thị Witschi vỡ chấm đỏ với sai số nhảy vọt `+18` tới `+62 s/ngày` và lỗi nhịp lên tới `2.8 ms` (`MAGNETIZED ALARM`).
   - Chọn **`Silicon Spiromax (Si)`**: Vòng hào quang bảo vệ xanh ngọc kích hoạt, đồ thị trở lại đường thẳng xanh chuẩn COSC với độ lệch chỉ `+0.2..+0.4 s/ngày` và lỗi nhịp `0.05 ms` (`COSC IMMUNE (SI-14)`).

---

## 5. 7 Góc Máy Macro & Giải Phẫu 7 Lớp Bộ Máy / Cameras & 7-Layer Exploded Anatomy

- **Thanh 7 góc máy dưới sân khấu (`cam-hero` .. `cam-flatlay`):** Chọn nhanh *Hero 3/4*, *Cận Cảnh Tourbillon*, *Núm 3H*, *Đáy Sapphire Khắc Laser (Caseback)*, *Tách 7 Lớp (Exploded)*, *Dạ Quang (Lume)* hoặc *Phẳng Từ Trên (Flatlay)*.
- **Thanh trượt Exploded (`0% – 100%`) hoặc 7 nút `PLATE 01` – `PLATE 07`:**
  1. `01 Mainplate` — Đế Maillechort mạ Rhodium, vân tròn Perlage, dung sai `±0.003 mm`.
  2. `02 Gear Train` — Ổ cót kép & bánh răng thân khai 7.5:1 / 8:1, dung sai `±0.002 mm`.
  3. `03 Tourbillon` — Lồng Titanium Cấp 5 nặng `0.29g`, 42 chân kính ruby, dây tóc Breguet Overcoil (`0.29g / 60s`).
  4. `04 Skeleton Dial` — Cầu lộ cơ *Côtes de Genève*, cọc số vàng 18K phủ Super-LumiNova BGW9.
  5. `05 Hands Set` — Bộ kim Dauphine cắt vát kim cương + kim bấm giờ sơn đỏ ruby (`0.012g Balance`).
  6. `06 Octa Bezel` — Vành bát giác chải xước tuyến tính với 8 vít Torx Titanium thẳng hướng tâm (`50m Gasket`).
  7. `07 Sapphire Crystal` — Kính Corundum tổng hợp độ cứng 9 Mohs, phủ chống lóa 2 mặt (`99.4% Clarity`).

---

## 6. Cấu Hình Bespoke, 5 Phòng Lab Đo Lường & Lưu Trữ / Folio, Deep Labs & Vault

1. **Cột Bespoke Commission Folio (bên phải):** Chọn *Calibre*, *Case Metal*, *Dial Finish*, *Strap*, nhập dòng chữ **Khắc Laser Đáy Sapphire** (tự động lọc ký tự an toàn, tối đa 24 ký tự) rồi bấm `Inspect Caseback ->` để lật mặt sau xem chữ khắc thật trên kính sapphire 3D.
2. **Cuộn xuống hoặc bấm thanh nav mở 5 tab `GENEVA HOROLOGY METROLOGY SUITE`:**
   - **Witschi Timegrapher:** Điều chỉnh cần gạt tốc độ (`-15..+15 s/d`), Beat Error (`0.0..0.8 ms`), Lift Angle (`48°..55°`) và tư thế đo (`DU / CD / 6H`) để đạt xếp hạng `GENEVA SEAL MASTER`.
   - **COSC Chronometer:** Kiểm tra bảng 6 tư thế ISO 3159 và buồng nhiệt `8°C / 23°C / 38°C`, xem đủ 5 tiêu chí đạt chuẩn COSC.
   - **Isochronism & Torque:** So sánh đường cong mô-men/biên độ/sai số trong 72 giờ giữa *Twin-Barrel Remontoir* và *Single Barrel*, kéo con trỏ thời gian `0h–72h`, thử sốc từ `0 / 1,000 / 15,000 G`.
   - **Auction Provenance:** Chọn nhà đấu giá (*Phillips Geneva / Christie's / Sotheby's*), số lượng giới hạn (`12 / 25 / 50`), bật/tắt *Box & Papers* (`+12% / -10%`) và *HMAC-SHA256 Service History* (`+18%`) để xem biểu đồ quạt 15 năm `P10 / P50 / P90`.
   - **Calibres & Vault:** So sánh bảng thông số 3 calibre, nạp lại hoặc xóa các cấu hình đã lưu trong Collector Vault, tải xuất hồ sơ **JSON / CSV (UTF-8 BOM)**.
3. **Chứng Nhận & Đặt Cọc:** Bấm **`Certificate`** để xem và in Chứng nhận COSC khổ A4, hoặc bấm **`Acquire via VietQR`** để mở cổng thanh toán MBBank VietQR EMVCo chuẩn ngân hàng Việt Nam.
