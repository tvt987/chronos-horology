import type { CameraPresetId, Language } from '../types/horology';

export interface I18nCopy {
  brandName: string;
  brandOrigin: string;
  navAtelier: string;
  navTimegrapher: string;
  navChronometer: string;
  navIsochronism: string;
  navProvenance: string;
  navVault: string;
  navSpecs: string;
  soundOn: string;
  soundOff: string;
  acquireCta: string;
  heroBadge: string;
  dragHint: string;
  timeWarpLabel: string;
  lumeNight: string;
  explodedLabel: string;
  chronoTitle: string;
  chronoStart: string;
  chronoPause: string;
  chronoLap: string;
  chronoReset: string;
  cameras: Record<CameraPresetId, string>;
  configTitle: string;
  configCalibre: string;
  configMetal: string;
  configDial: string;
  configStrap: string;
  configEngraving: string;
  engravingPlaceholder: string;
  engravingInspect: string;
  engravingHint: string;
  serialLabel: string;
  regenerateSerial: string;
  saveToVault: string;
  savedNotice: string;
  openCertificate: string;
  acquireVietQr: string;
  priceValuation: string;
  enterpriseLicenseTag: string;
  labBadge: string;
  labTitle: string;
  labSubtitle: string;
  powerReserveLabel: string;
  windCrownBtn: string;
  thermalChamberLabel: string;
  coscPass: string;
  coscFail: string;
  coscMeanRate: string;
  coscVariation: string;
  coscAmplitude: string;
  coscBeatError: string;
  coscPositionsTitle: string;
  torqueChartTitle: string;
  torqueCurveLegendTorque: string;
  torqueCurveLegendAmp: string;
  lapsTitle: string;
  lapsEmpty: string;
  lapColNum: string;
  lapColSplit: string;
  lapColTotal: string;
  lapColTachy: string;
  specsBadge: string;
  specsTitle: string;
  specsSubtitle: string;
  vaultBadge: string;
  vaultTitle: string;
  vaultSubtitle: string;
  vaultEmpty: string;
  vaultLoad: string;
  vaultDelete: string;
  exportJson: string;
  exportCsv: string;
  certTitle: string;
  certSubtitle: string;
  certPrint: string;
  certClose: string;
  certVerifiedBy: string;
  checkoutTitle: string;
  checkoutSubtitle: string;
  modeEnterpriseTitle: string;
  modeEnterpriseDesc: string;
  modeDepositTitle: string;
  modeDepositDesc: string;
  bankLabel: string;
  accountNumberLabel: string;
  accountHolderLabel: string;
  amountLabel: string;
  transferMemoLabel: string;
  copyBtn: string;
  copiedBtn: string;
  liveQrLabel: string;
  offlineQrLabel: string;
  confirmPaymentBtn: string;
  paymentConfirmedMsg: string;
  footerTagline: string;
  anatomyTitle: string;
  anatomyHallmark: string;
  anatomyMetallurgy: string;
  anatomyTolerance: string;
  anatomyCollapse: string;
  tgBadge: string;
  tgTitle: string;
  tgSubtitle: string;
  tgRegulatorLabel: string;
  tgBeatErrorLabel: string;
  tgLiftAngleLabel: string;
  tgPositionLabel: string;
  tgResetRegulator: string;
  tgRateReadout: string;
  tgAmpReadout: string;
  tgBeatErrReadout: string;
  tgLiftReadout: string;
  tgPassBadge: string;
  tgFailBadge: string;
  tgTraceLegendTick: string;
  tgTraceLegendTock: string;
  tgOscilloscopeLabel: string;
}

export const I18N: Record<Language, I18nCopy> = {
  en: {
    brandName: 'CHRONOS',
    brandOrigin: 'GENÈVE • HAUTE HORLOGERIE',
    navAtelier: 'Atelier 3D',
    navTimegrapher: 'Timegrapher',
    navChronometer: 'COSC Lab',
    navIsochronism: '72h Isochronism',
    navProvenance: 'Auction Ledger',
    navVault: 'Vault',
    navSpecs: 'Calibres',
    soundOn: '4Hz Escapement ON',
    soundOff: '4Hz Escapement',
    acquireCta: 'Acquire / VietQR',
    heroBadge: 'GENEVA MASTER WATCHMAKER 3D WORKBENCH • v4.0',
    dragHint: 'Drag to orbit 360°',
    timeWarpLabel: 'Warp',
    lumeNight: 'Lume Night',
    explodedLabel: 'Exploded Calibre',
    chronoTitle: 'Chronograph',
    chronoStart: 'Start',
    chronoPause: 'Pause',
    chronoLap: 'Split',
    chronoReset: 'Reset',
    cameras: {
      hero: 'Hero 3/4',
      tourbillon: 'Tourbillon Macro',
      crown: 'Crown Profile',
      caseback: 'Exhibition Back',
      exploded: 'Exploded Calibre',
      lume: 'Lume Night',
      flatlay: 'Flat Lay',
    },
    configTitle: 'Bespoke Atelier Configurator',
    configCalibre: 'Manufacture Calibre',
    configMetal: 'Case Architecture',
    configDial: 'Skeleton Dial Finish',
    configStrap: 'Articulated Strap',
    configEngraving: 'Caseback Laser Engraving',
    engravingPlaceholder: 'UP TO 24 CHARACTERS',
    engravingInspect: 'Inspect Back',
    engravingHint: 'Laser-etched onto exhibition sapphire ring (max 24 chars)',
    serialLabel: 'Allocation Serial',
    regenerateSerial: 'New Serial',
    saveToVault: 'Save to Vault',
    savedNotice: 'Saved to Collector Vault',
    openCertificate: 'A4 COSC Certificate',
    acquireVietQr: 'Acquire via MBBank VietQR',
    priceValuation: 'Maison Bespoke Valuation',
    enterpriseLicenseTag: 'Commercial Flagship License: 26.900.000 VND',
    labBadge: 'ISO 3159 CHRONOMETRY & BARREL PHYSICS',
    labTitle: 'COSC 6-Position Chronometer & 72h Barrel Torque Lab',
    labSubtitle:
      'Real-time Nivaflex mainspring torque discharge, balance wheel isochronism, gravitational poise across 6 COSC orientations, and thermal drift telemetry.',
    powerReserveLabel: 'Mainspring Power Reserve',
    windCrownBtn: 'Wind Crown (+12h)',
    thermalChamberLabel: 'Thermal Chamber',
    coscPass: 'COSC CERTIFIED',
    coscFail: 'OUT OF TOLERANCE',
    coscMeanRate: 'Mean Daily Rate',
    coscVariation: 'Max Rate Spread',
    coscAmplitude: 'Balance Amplitude',
    coscBeatError: 'Beat Error',
    coscPositionsTitle: '6-Position Gravitational Audit (ISO 3159: -4 / +6 s/d)',
    torqueChartTitle: '72-Hour Mainspring Torque & Isochronism Curve',
    torqueCurveLegendTorque: 'Barrel Torque (N·mm)',
    torqueCurveLegendAmp: 'Balance Amplitude (°)',
    lapsTitle: 'Column-Wheel Chronograph Split-Lap Telemetry',
    lapsEmpty: 'Start the chronograph on the 3D watch and click Split to capture split-lap intervals & tachymeter speed.',
    lapColNum: 'Lap',
    lapColSplit: 'Split Delta',
    lapColTotal: 'Elapsed',
    lapColTachy: 'Tachymeter',
    specsBadge: 'MANUFACTURE CALIBRE ENGINEERING',
    specsTitle: 'Three Flagship Tourbillon Architectures',
    specsSubtitle:
      'Hand-beveled bridges, synthetic ruby chatons, and mathematically coupled gear trains engineered for museum-grade mechanical longevity.',
    vaultBadge: 'COLLECTOR ARCHIVE • LOCAL VAULT',
    vaultTitle: 'Saved Bespoke Allocations',
    vaultSubtitle:
      'Persist custom configurations locally, inspect technical dossiers in UTF-8 BOM JSON/CSV, or reload directly onto the 3D stage.',
    vaultEmpty: 'No timepieces saved in your Collector Vault yet. Configure your bespoke calibre above and save.',
    vaultLoad: 'Load in 3D',
    vaultDelete: 'Remove',
    exportJson: 'Export JSON (BOM)',
    exportCsv: 'Export CSV (BOM)',
    certTitle: 'CONTROLE OFFICIEL SUISSE DES CHRONOMETRES',
    certSubtitle: 'Official Individual Movement Authenticity & Technical Specification Dossier',
    certPrint: 'Print A4 Certificate',
    certClose: 'Close',
    certVerifiedBy: 'CHRONOS GENEVE MANUFACTURE • DIGITAL VERIFICATION QR',
    checkoutTitle: 'Maison Acquisition & Live MBBank VietQR',
    checkoutSubtitle:
      'Instant NAPAS 247 settlement via MBBank VietQR. Select either the 26.900.000 VND Enterprise Commercial Flagship Source License or Collector Build Allocation Deposit.',
    modeEnterpriseTitle: 'Enterprise Flagship License',
    modeEnterpriseDesc: 'Full commercial source code, 3D tourbillon engine & deployment rights',
    modeDepositTitle: 'Collector Allocation Deposit',
    modeDepositDesc: 'Reserves bespoke serial build slot & Geneva COSC testing queue',
    bankLabel: 'Beneficiary Bank',
    accountNumberLabel: 'Account Number',
    accountHolderLabel: 'Account Holder',
    amountLabel: 'Settlement Amount',
    transferMemoLabel: 'Transfer Reference',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    liveQrLabel: 'Live Official MBBank VietQR (img.vietqr.io)',
    offlineQrLabel: 'EMVCo CRC-16 Verification QR',
    confirmPaymentBtn: 'Confirm Transfer Initiated',
    paymentConfirmedMsg: 'Transfer reference logged. Present your Serial Allocation & COSC Dossier for instant verification.',
    footerTagline: 'CHRONOS HOROLOGY 3D v4.0 • Geneva Master Watchmaker 3D Workbench • 10x Optical Loupe + 15,000G Magnet Lab + Flyback Tourbillon + .NET 10 Vault API',
    anatomyTitle: '7-Layer Exploded Calibre Anatomy Inspector (Poincon de Geneve)',
    anatomyHallmark: 'Geneva Seal Finish',
    anatomyMetallurgy: 'Metallurgy & Jewels',
    anatomyTolerance: 'Tolerance / Mass',
    anatomyCollapse: 'Assemble Case',
    tgBadge: 'WITSCHI ACOUSTIC CHRONOSCOPE • LIVE DOT-TRACE',
    tgTitle: 'Watchmaker Acoustic Timegrapher Bench',
    tgSubtitle:
      'Calibrate the Breguet hairspring regulator index, balance beat error, and pallet lift angle while inspecting live upper/lower escapement dot-trace slopes against ISO 3159 COSC thresholds.',
    tgRegulatorLabel: 'Hairspring Regulator Index',
    tgBeatErrorLabel: 'Beat Error (Tick / Tock Split)',
    tgLiftAngleLabel: 'Escapement Lift Angle',
    tgPositionLabel: 'Testing Orientation',
    tgResetRegulator: 'Factory Zero',
    tgRateReadout: 'Instantaneous Rate',
    tgAmpReadout: 'Balance Amplitude',
    tgBeatErrReadout: 'Beat Error',
    tgLiftReadout: 'Lift / Freq',
    tgPassBadge: 'ISO 3159 COSC PASS (-4.0 / +6.0 s/d)',
    tgFailBadge: 'ISO 3159 COSC FAIL — REGULATE HAIRSPRING',
    tgTraceLegendTick: 'Upper Impulse (Tick)',
    tgTraceLegendTock: 'Lower Impulse (Tock)',
    tgOscilloscopeLabel: 'Swiss Lever 3-Peak Acoustic Signature (Unlock / Impulse / Drop)',
  },
  vi: {
    brandName: 'CHRONOS',
    brandOrigin: 'GENÈVE • CHẾ TÁC CƠ KHÍ ĐỈNH CAO',
    navAtelier: 'Xưởng 3D',
    navTimegrapher: 'Máy Đo Nhịp',
    navChronometer: 'Lab COSC',
    navIsochronism: 'Ổ Cót Kép 72h',
    navProvenance: 'Đấu Giá 15 Năm',
    navVault: 'Kho Sưu Tập',
    navSpecs: 'Bộ Máy',
    soundOn: 'Âm Bộ Thoát 4Hz BẬT',
    soundOff: 'Âm Bộ Thoát 4Hz',
    acquireCta: 'Đặt Mua / VietQR',
    heroBadge: 'BÀN CHẾ TÁC BẬC THẦY GENEVA 3D • v4.0',
    dragHint: 'Kéo chuột xoay 360°',
    timeWarpLabel: 'Tốc Độ',
    lumeNight: 'Dạ Quang Đêm',
    explodedLabel: 'Tách 7 Lớp Máy',
    chronoTitle: 'Bấm Giờ',
    chronoStart: 'Chạy',
    chronoPause: 'Dừng',
    chronoLap: 'Tách Vòng',
    chronoReset: 'Đặt Lại',
    cameras: {
      hero: 'Góc 3/4 Chuẩn',
      tourbillon: 'Cận Tourbillon',
      crown: 'Góc Núm Vặn',
      caseback: 'Đáy Lộ Cơ',
      exploded: 'Tách 7 Lớp',
      lume: 'Dạ Quang Đêm',
      flatlay: 'Nhìn Thẳng',
    },
    configTitle: 'Tùy Biến Chế Tác Độc Bản',
    configCalibre: 'Bộ Máy Calibre',
    configMetal: 'Vật Liệu Vỏ',
    configDial: 'Hoàn Thiện Mặt Lộ Cơ',
    configStrap: 'Dây Đeo Chế Tác',
    configEngraving: 'Khắc Laser Đáy Kính',
    engravingPlaceholder: 'TỐI ĐA 24 KÝ TỰ',
    engravingInspect: 'Soi Đáy Máy',
    engravingHint: 'Khắc laser trực tiếp lên vòng đáy lộ cơ (tối đa 24 ký tự)',
    serialLabel: 'Số Serial Định Danh',
    regenerateSerial: 'Đổi Serial',
    saveToVault: 'Lưu Kho Sưu Tập',
    savedNotice: 'Đã lưu vào Kho Sưu Tập',
    openCertificate: 'Chứng Nhận COSC A4',
    acquireVietQr: 'Thanh Toán MBBank VietQR',
    priceValuation: 'Định Giá Chế Tác Maison',
    enterpriseLicenseTag: 'Bản Quyền Mã Nguồn Doanh Nghiệp: 26.900.000 VND',
    labBadge: 'CHUẨN COSC ISO 3159 & VẬT LÝ Ổ CÓT',
    labTitle: 'Phòng Thí Nghiệm Sai Số COSC 6 Tư Thế & Mô-Men Ổ Cót 72 Giờ',
    labSubtitle:
      'Mô phỏng suy giảm mô-men xoắn dây cót Nivaflex, độ đẳng thời bánh lắc, sai số trọng lực qua 6 tư thế COSC và biến thiên nhiệt độ thực tế.',
    powerReserveLabel: 'Mức Trữ Cót Hiện Tại',
    windCrownBtn: 'Lên Dây Cót (+12h)',
    thermalChamberLabel: 'Buồng Nhiệt Độ',
    coscPass: 'ĐẠT CHUẨN COSC',
    coscFail: 'VƯỢT NGƯỠNG SAI SỐ',
    coscMeanRate: 'Sai Số Trung Bình',
    coscVariation: 'Độ Lệch Lớn Nhất',
    coscAmplitude: 'Biên Độ Bánh Lắc',
    coscBeatError: 'Lỗi Nhịp Beat Error',
    coscPositionsTitle: 'Kiểm Định Trọng Lực 6 Tư Thế (ISO 3159: -4 / +6 giây/ngày)',
    torqueChartTitle: 'Đồ Thị Mô-Men Ổ Cót 72 Giờ & Biên Độ Bánh Lắc',
    torqueCurveLegendTorque: 'Mô-men Ổ Cót (N·mm)',
    torqueCurveLegendAmp: 'Biên Độ Bánh Lắc (°)',
    lapsTitle: 'Bảng Ghi Nhịp Bấm Giờ Bánh Xe Cột (Split-Lap)',
    lapsEmpty: 'Hãy nhấn Chạy bấm giờ trên đồng hồ 3D rồi bấm Tách Vòng để đo thời gian chặng và tốc độ Tachymeter.',
    lapColNum: 'Vòng',
    lapColSplit: 'Thời Gian Chặng',
    lapColTotal: 'Tổng Thời Gian',
    lapColTachy: 'Tachymeter',
    specsBadge: 'KỸ THUẬT CHẾ TÁC BỘ MÁY',
    specsTitle: 'Ba Kiến Trúc Tourbillon Flagship',
    specsSubtitle:
      'Cầu máy vát cạnh thủ công, chân kính ruby tổng hợp và hệ bánh răng đồng trục chuẩn xác từng tỷ số truyền.',
    vaultBadge: 'KHO LƯU TRỮ NHÀ SƯU TẬP',
    vaultTitle: 'Các Phiên Bản Độc Bản Đã Lưu',
    vaultSubtitle:
      'Lưu cấu hình cục bộ, xuất hồ sơ kỹ thuật JSON/CSV chuẩn UTF-8 BOM hoặc nạp lại tức thì lên sân khấu 3D.',
    vaultEmpty: 'Chưa có mẫu đồng hồ nào trong Kho Sưu Tập. Hãy tùy biến bộ máy ở trên và bấm Lưu.',
    vaultLoad: 'Nạp Lên 3D',
    vaultDelete: 'Xóa',
    exportJson: 'Xuất JSON (BOM)',
    exportCsv: 'Xuất CSV (BOM)',
    certTitle: 'CHỨNG NHẬN CHRONOMETER THỤY SĨ COSC',
    certSubtitle: 'Hồ Sơ Xác Thực Bộ Máy Cá Nhân Hóa & Thông Số Kỹ Thuật Chuẩn A4',
    certPrint: 'In Chứng Nhận A4',
    certClose: 'Đóng',
    certVerifiedBy: 'CHRONOS GENÈVE MANUFACTURE • MÃ QR XÁC THỰC SỐ',
    checkoutTitle: 'Đặt Chế Tác & Thanh Toán MBBank VietQR',
    checkoutSubtitle:
      'Chuyển khoản NAPAS 247 tức thì qua MBBank VietQR. Chọn gói Bản Quyền Mã Nguồn Flagship 26.900.000 VND hoặc Đặt Cọc Giữ Suất Chế Tác Độc Bản.',
    modeEnterpriseTitle: 'Bản Quyền Mã Nguồn Flagship',
    modeEnterpriseDesc: 'Toàn bộ mã nguồn thương mại, engine 3D Tourbillon & quyền triển khai',
    modeDepositTitle: 'Đặt Cọc Suất Chế Tác Độc Bản',
    modeDepositDesc: 'Giữ mã Serial cá nhân hóa & lịch kiểm định COSC Geneva',
    bankLabel: 'Ngân Hàng Thụ Hưởng',
    accountNumberLabel: 'Số Tài Khoản',
    accountHolderLabel: 'Chủ Tài Khoản',
    amountLabel: 'Số Tiền Thanh Toán',
    transferMemoLabel: 'Nội Dung Chuyển Khoản',
    copyBtn: 'Sao chép',
    copiedBtn: 'Đã chép',
    liveQrLabel: 'Mã VietQR Chính Thức MBBank (img.vietqr.io)',
    offlineQrLabel: 'Mã QR Xác Thực EMVCo CRC-16',
    confirmPaymentBtn: 'Xác Nhận Đã Chuyển Khoản',
    paymentConfirmedMsg: 'Đã ghi nhận mã tham chiếu giao dịch. Vui lòng giữ số Serial & Chứng Nhận COSC để đối soát.',
    footerTagline: 'CHRONOS HOROLOGY 3D v4.0 • Bàn Chế Tác Bậc Thầy Geneva 3D • Kính Lúp 10x + Lab Từ Trường 15.000G + Flyback Tourbillon + .NET 10 Vault API',
    anatomyTitle: 'Thanh Kiểm Định 7 Lớp Tách Bộ Máy (Poincon de Geneve)',
    anatomyHallmark: 'Hoàn Thiện Chuẩn Geneva',
    anatomyMetallurgy: 'Hợp Kim & Chân Kính',
    anatomyTolerance: 'Dung Sai / Khối Lượng',
    anatomyCollapse: 'Khép Vỏ Máy',
    tgBadge: 'MÁY ĐO NHỊP ÂM HỌC WITSCHI • ĐỒ THỊ CHẤM THỜI GIAN THỰC',
    tgTitle: 'Bàn Cân Chỉnh Đồng Hồ & Máy Đo Nhịp Âm Học Timegrapher',
    tgSubtitle:
      'Tinh chỉnh cần điều tốc dây tóc Breguet, sai lệch nhịp Beat Error và góc nâng Lift Angle để quan sát độ dốc đường chấm Tick/Tock đối chiếu trực tiếp chuẩn ISO 3159 COSC.',
    tgRegulatorLabel: 'Cần Điều Tốc Dây Tóc (Regulator)',
    tgBeatErrorLabel: 'Sai Lệch Nhịp Beat Error (Tick / Tock)',
    tgLiftAngleLabel: 'Góc Nâng Ngựa (Lift Angle)',
    tgPositionLabel: 'Tư Thế Kiểm Định',
    tgResetRegulator: 'Về Chuẩn Xưởng',
    tgRateReadout: 'Sai Số Tức Thời',
    tgAmpReadout: 'Biên Độ Bánh Lắc',
    tgBeatErrReadout: 'Lỗi Nhịp Beat Error',
    tgLiftReadout: 'Góc Nâng / Tần Số',
    tgPassBadge: 'ĐẠT CHUẨN ISO 3159 COSC (-4.0 / +6.0 s/d)',
    tgFailBadge: 'KHÔNG ĐẠT COSC — CẦN CHỈNH DÂY TÓC',
    tgTraceLegendTick: 'Xung Trên (Tick)',
    tgTraceLegendTock: 'Xung Dưới (Tock)',
    tgOscilloscopeLabel: 'Biên Dạng Âm Học 3 Đỉnh Bộ Thoát Thụy Sĩ (Mở / Đẩy / Rơi)',
  },
};
