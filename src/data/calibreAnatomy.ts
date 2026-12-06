import type { CalibreAnatomyLayer } from '../types/horology';

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export const CALIBRE_ANATOMY_LAYERS: ReadonlyArray<CalibreAnatomyLayer> = [
  {
    layerNumber: 1,
    code: '01',
    nameEn: '01 Mainplate & Case Architecture',
    nameVi: '01 \u0110\u1ebf M\u00e1y Mainplate & Khung V\u1ecf',
    shortLabelEn: '01 Mainplate',
    shortLabelVi: '01 Khung M\u00e1y',
    explodeTarget: 0.22,
    hallmarkFinishEn: 'Circular Perlage \u2022 Hand-Beveled 45\u00b0 Anglage',
    hallmarkFinishVi: 'V\u00e2n Tr\u00f2n Perlage \u2022 V\u00e1t C\u1ea1nh 45\u00b0 Th\u1ee7 C\u00f4ng',
    metallurgyEn: 'Maillechort Rhodium Plate \u2022 12 Synthetic Ruby Chatons',
    metallurgyVi: '\u0110\u1ebf Maillechort M\u1ea1 Rhodium \u2022 12 Ch\u00e2n K\u00ednh Ruby',
    toleranceSpec: '\u00b10.003 mm',
  },
  {
    layerNumber: 2,
    code: '02',
    nameEn: '02 Gear Train & Twin Barrel',
    nameVi: '02 H\u1ec7 B\u00e1nh R\u0103ng & \u1ed4 C\u00f3t K\u00e9p',
    shortLabelEn: '02 Gear Train',
    shortLabelVi: '02 B\u00e1nh R\u0103ng',
    explodeTarget: 0.36,
    hallmarkFinishEn: 'C\u00f4tes de Gen\u00e8ve Stripes \u2022 Mirror-Polished Pinion Leaves',
    hallmarkFinishVi: 'V\u00e2n C\u00f4tes de Gen\u00e8ve \u2022 \u0110\u00e1nh B\u00f3ng G\u01b0\u01a1ng Tr\u1ee5c Nh\u00f4ng',
    metallurgyEn: 'Nivaflex Mainspring \u2022 7.5:1 & 8:1 Involute Wheels',
    metallurgyVi: 'D\u00e2y C\u00f3t Nivaflex \u2022 B\u00e1nh R\u0103ng Th\u00e2n Khai 7.5:1 & 8:1',
    toleranceSpec: '\u00b10.002 mm',
  },
  {
    layerNumber: 3,
    code: '03',
    nameEn: '03 Flying Tourbillon Cage',
    nameVi: '03 L\u1ed3ng Flying Tourbillon Bay',
    shortLabelEn: '03 Tourbillon',
    shortLabelVi: '03 Tourbillon',
    explodeTarget: 0.52,
    hallmarkFinishEn: 'Black-Polished Upper Bridge \u2022 Anglage 45\u00b0 Interior Angles',
    hallmarkFinishVi: '\u0110\u00e1nh B\u00f3ng \u0110en G\u01b0\u01a1ng \u2022 G\u00f3c Trong Anglage 45\u00b0',
    metallurgyEn: 'Grade-5 Titanium Cage (Mass 0.29g) \u2022 42 Ruby Jewels \u2022 Breguet Overcoil',
    metallurgyVi: 'L\u1ed3ng Titanium C\u1ea5p 5 (Kh\u1ed1i l\u01b0\u1ee3ng 0.29g) \u2022 42 Ch\u00e2n K\u00ednh Ruby',
    toleranceSpec: '0.29g / 60s',
  },
  {
    layerNumber: 4,
    code: '04',
    nameEn: '04 Openworked Skeleton Dial',
    nameVi: '04 M\u1eb7t S\u1ed1 L\u1ed9 C\u01a1 Skeleton',
    shortLabelEn: '04 Skeleton Dial',
    shortLabelVi: '04 M\u1eb7t L\u1ed9 C\u01a1',
    explodeTarget: 0.66,
    hallmarkFinishEn: 'C\u00f4tes de Gen\u00e8ve Openworked Bridges \u2022 Satin Chapter Ring',
    hallmarkFinishVi: 'C\u1ea7u L\u1ed9 C\u01a1 C\u00f4tes de Gen\u00e8ve \u2022 V\u00f2ng Chia Ph\u00fat Ch\u1ea3i X\u01b0\u1edbc',
    metallurgyEn: 'Applied 18K Gold Indices \u2022 Swiss Super-LumiNova BGW9',
    metallurgyVi: 'C\u1ecdc S\u1ed1 V\u00e0ng 18K \u2022 D\u1ea1 Quang Super-LumiNova BGW9',
    toleranceSpec: '\u00b10.005 mm',
  },
  {
    layerNumber: 5,
    code: '05',
    nameEn: '05 Dauphine Hands & Chrono Sweep',
    nameVi: '05 B\u1ed9 Kim Dauphine & Kim B\u1ea5m Gi\u1edd',
    shortLabelEn: '05 Hands Set',
    shortLabelVi: '05 B\u1ed9 Kim',
    explodeTarget: 0.78,
    hallmarkFinishEn: 'Diamond-Cut Faceted Bevels \u2022 Counterpoised Sweep',
    hallmarkFinishVi: 'C\u1eaft Kim C\u01b0\u01a1ng \u0110a Di\u1ec7n \u2022 \u0110\u1ed1i Tr\u1ecdng C\u00e2n B\u1eb1ng \u0110\u1ed9ng',
    metallurgyEn: '18K Faceted Dauphine \u2022 Heat-Lacquered Ruby Chrono Hand',
    metallurgyVi: 'Kim Dauphine V\u00e0ng 18K \u2022 Kim B\u1ea5m Gi\u1edd S\u01a1n \u0110\u1ecf Ruby',
    toleranceSpec: '0.012g Balance',
  },
  {
    layerNumber: 6,
    code: '06',
    nameEn: '06 Octagonal Architectural Bezel',
    nameVi: '06 V\u00e0nh Bezel B\u00e1t Gi\u00e1c Ch\u1ebf T\u00e1c',
    shortLabelEn: '06 Octa Bezel',
    shortLabelVi: '06 V\u00e0nh Bezel',
    explodeTarget: 0.9,
    hallmarkFinishEn: 'Linear Satin Brushing \u2022 45\u00b0 Mirror Chamfered Flanks',
    hallmarkFinishVi: 'Ch\u1ea3i X\u01b0\u1edbc Tuy\u1ebfn T\u00ednh \u2022 V\u00e1t B\u00f3ng G\u01b0\u01a1ng 45\u00b0',
    metallurgyEn: '8 Spline-Aligned Grade-5 Titanium Torx Screws',
    metallurgyVi: '8 \u1ed0c V\u00edt Titanium C\u1ea5p 5 C\u0103n Th\u1eb3ng H\u01b0\u1edbng T\u00e2m',
    toleranceSpec: '50m Gasket',
  },
  {
    layerNumber: 7,
    code: '07',
    nameEn: '07 Box-Domed Sapphire Crystal',
    nameVi: '07 K\u00ednh Sapphire Nguy\u00ean Kh\u1ed1i',
    shortLabelEn: '07 Sapphire Crystal',
    shortLabelVi: '07 K\u00ednh Sapphire',
    explodeTarget: 1.0,
    hallmarkFinishEn: 'Optical Diamond Lapping \u2022 Dual-Side Anti-Reflective Coat',
    hallmarkFinishVi: 'M\u00e0i Quang H\u1ecdc Kim C\u01b0\u01a1ng \u2022 Ph\u1ee7 Ch\u1ed1ng L\u00f3a 2 M\u1eb7t',
    metallurgyEn: 'Synthetic Corundum (Al2O3) \u2022 Hardness 9 Mohs / 2,000 HV',
    metallurgyVi: 'Corundum T\u1ed5ng H\u1ee3p (Al2O3) \u2022 \u0110\u1ed9 C\u1ee9ng 9 Mohs / 2,000 HV',
    toleranceSpec: '99.4% Clarity',
  },
] as const;

export function getCalibreAnatomyLayer(layerNumber: number): CalibreAnatomyLayer {
  return (
    CALIBRE_ANATOMY_LAYERS.find((layer) => layer.layerNumber === layerNumber) ??
    CALIBRE_ANATOMY_LAYERS[0]
  );
}

export function resolveLayerFromExplode(explodeProgress: number): CalibreAnatomyLayer {
  const clamped = clamp01(explodeProgress);
  let best = CALIBRE_ANATOMY_LAYERS[0];
  let bestDist = Math.abs(clamped - best.explodeTarget);
  for (const layer of CALIBRE_ANATOMY_LAYERS) {
    const dist = Math.abs(clamped - layer.explodeTarget);
    if (dist < bestDist) {
      best = layer;
      bestDist = dist;
    }
  }
  return best;
}
