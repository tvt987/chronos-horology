import {
  USD_EXCHANGE_RATE,
  getCalibreById,
  getCaseMetalById,
} from '../data/horologyCatalog';
import type {
  AuctionHouseId,
  AuctionMetalId,
  AuctionProvenanceInput,
  AuctionProvenanceReport,
  AuctionValuationPoint,
  CalibreId,
  CaseMetalId,
  ProductionEditionSize,
} from '../types/horology';

export const AUCTION_HORIZON_MIN_YEARS = 1;
export const AUCTION_HORIZON_MAX_YEARS = 15;
export const HMAC_PROVENANCE_PREMIUM_MULTIPLIER = 1.18;
export const BOX_AND_PAPERS_FULL_MULTIPLIER = 1.12;
export const BOX_AND_PAPERS_MISSING_MULTIPLIER = 0.9;

interface MetalAuctionProfile {
  labelEn: string;
  labelVi: string;
  baseCagr: number;
  metalAuctionPremium: number;
  volatility: number;
}

export const AUCTION_METAL_PROFILES: Record<AuctionMetalId, MetalAuctionProfile> = {
  titanium: {
    labelEn: 'Grade 5 Titanium',
    labelVi: 'Titanium Cấp 5',
    baseCagr: 0.052,
    metalAuctionPremium: 1.0,
    volatility: 0.032,
  },
  'rose-gold': {
    labelEn: '18K Rose Gold (5N)',
    labelVi: 'Vàng Hồng 18K (5N)',
    baseCagr: 0.068,
    metalAuctionPremium: 1.06,
    volatility: 0.036,
  },
  platinum: {
    labelEn: '950 Platinum',
    labelVi: 'Bạch Kim 950',
    baseCagr: 0.089,
    metalAuctionPremium: 1.15,
    volatility: 0.042,
  },
};

export const EDITION_SCARCITY_PROFILES: Record<
  ProductionEditionSize,
  { cagrBonus: number; initialFactor: number; volatilityAddon: number }
> = {
  12: { cagrBonus: 0.034, initialFactor: 1.14, volatilityAddon: 0.014 },
  25: { cagrBonus: 0.018, initialFactor: 1.06, volatilityAddon: 0.008 },
  50: { cagrBonus: 0.004, initialFactor: 0.98, volatilityAddon: 0.004 },
};

export const AUCTION_HOUSE_PROFILES: Record<
  AuctionHouseId,
  { label: string; shortLabel: string; houseMultiplier: number; city: string }
> = {
  'phillips-geneva': {
    label: 'Phillips Geneva Watch Auction',
    shortLabel: 'Phillips Geneva',
    houseMultiplier: 1.07,
    city: 'Geneva',
  },
  'christies-geneva': {
    label: "Christie's Rare Watches Geneva",
    shortLabel: "Christie's",
    houseMultiplier: 1.03,
    city: 'Geneva',
  },
  'sothebys-fine-watches': {
    label: "Sotheby's Important Watches",
    shortLabel: "Sotheby's",
    houseMultiplier: 1.01,
    city: 'Geneva / Zurich',
  },
};

const CALIBRE_COMPLICATION_CAGR_BONUS: Record<CalibreId, number> = {
  t01: 0.0,
  rattrapante: 0.01,
  perpetual: 0.015,
};

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function roundTo(val: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

/**
 * Maps any configurator CaseMetalId onto one of the 3 headline collector auction metals.
 */
export function resolveAuctionMetalId(metalId: CaseMetalId): AuctionMetalId {
  if (metalId === 'titanium' || metalId === 'rose-gold' || metalId === 'platinum') {
    return metalId;
  }
  return 'titanium';
}

/**
 * Computes boutique retail acquisition price (USD) for a calibre + case metal pairing.
 */
export function computeRetailAcquisitionUsd(
  calibreId: CalibreId,
  caseMetal: AuctionMetalId,
): number {
  const calibre = getCalibreById(calibreId);
  const metal = getCaseMetalById(caseMetal);
  const totalVnd = calibre.basePriceVnd + metal.priceDeltaVnd;
  return Math.round(totalVnd / USD_EXCHANGE_RATE);
}

/**
 * Models 15-year secondary auction appreciation bands (P10 Conservative / P50 Median / P90 Trophy Auction)
 * across Phillips Geneva, Christie's, and Sotheby's incorporating metal rarity, production scarcity,
 * Box & Papers completeness, and continuous HMAC-SHA256 Service History (+18% provenance premium).
 */
export function computeAuctionProvenanceModel(
  input: AuctionProvenanceInput,
): AuctionProvenanceReport {
  const calibre = getCalibreById(input.calibreId);
  const metalProfile = AUCTION_METAL_PROFILES[input.caseMetal];
  const scarcityProfile = EDITION_SCARCITY_PROFILES[input.editionSize];
  const houseProfile = AUCTION_HOUSE_PROFILES[input.auctionHouse];

  const horizonYears = Math.round(
    clamp(input.horizonYears, AUCTION_HORIZON_MIN_YEARS, AUCTION_HORIZON_MAX_YEARS),
  );

  const retailPriceUsd = computeRetailAcquisitionUsd(input.calibreId, input.caseMetal);
  const boxPapersFactor = input.hasBoxAndPapers
    ? BOX_AND_PAPERS_FULL_MULTIPLIER
    : BOX_AND_PAPERS_MISSING_MULTIPLIER;
  const hmacFactor = input.hasHmacServiceHistory
    ? HMAC_PROVENANCE_PREMIUM_MULTIPLIER
    : 1.0;

  const provenanceMultiplier = roundTo(boxPapersFactor * hmacFactor, 4);
  const secondaryDayZeroBase =
    retailPriceUsd *
    metalProfile.metalAuctionPremium *
    scarcityProfile.initialFactor *
    houseProfile.houseMultiplier *
    boxPapersFactor *
    hmacFactor;

  const annualMedianRate =
    metalProfile.baseCagr +
    scarcityProfile.cagrBonus +
    CALIBRE_COMPLICATION_CAGR_BONUS[calibre.id];
  const mu = Math.log(1 + annualMedianRate);
  const sigma = metalProfile.volatility + scarcityProfile.volatilityAddon;

  const series: AuctionValuationPoint[] = [];

  for (let year = 0; year <= AUCTION_HORIZON_MAX_YEARS; year += 1) {
    if (year === 0) {
      const baseRounded = Math.round(secondaryDayZeroBase);
      series.push({
        year: 0,
        p10ConservativeUsd: baseRounded,
        p50MedianUsd: baseRounded,
        p90TrophyUsd: baseRounded,
      });
      continue;
    }

    const sqrtT = Math.sqrt(year);
    const p50 = Math.round(secondaryDayZeroBase * Math.exp(mu * year));
    const p10 = Math.round(
      secondaryDayZeroBase *
        Math.exp((mu - 0.52 * sigma) * year - 0.68 * sigma * sqrtT),
    );
    const p90 = Math.round(
      secondaryDayZeroBase *
        Math.exp((mu + 0.5 * sigma) * year + 0.82 * sigma * sqrtT),
    );

    series.push({
      year,
      p10ConservativeUsd: Math.min(p10, p50 - 1),
      p50MedianUsd: p50,
      p90TrophyUsd: Math.max(p90, p50 + 1),
    });
  }

  const horizonValuation = series[horizonYears];
  const totalMedianGainPct = roundTo(
    ((horizonValuation.p50MedianUsd - retailPriceUsd) / retailPriceUsd) * 100,
    1,
  );

  const liquidityGrade: AuctionProvenanceReport['liquidityGrade'] =
    input.editionSize === 12 &&
    input.hasBoxAndPapers &&
    input.hasHmacServiceHistory &&
    input.caseMetal === 'platinum'
      ? 'TROPHY MUSEUM TIER'
      : input.hasHmacServiceHistory && input.hasBoxAndPapers
        ? 'BLUE-CHIP COLLECTOR'
        : 'ESTABLISHED SECONDARY';

  return {
    calibreId: calibre.id,
    calibreCode: calibre.code,
    caseMetal: input.caseMetal,
    editionSize: input.editionSize,
    auctionHouse: input.auctionHouse,
    auctionHouseLabel: houseProfile.label,
    hasBoxAndPapers: input.hasBoxAndPapers,
    hasHmacServiceHistory: input.hasHmacServiceHistory,
    horizonYears,
    retailPriceUsd,
    provenanceMultiplier,
    hmacPremiumPct: input.hasHmacServiceHistory ? 18 : 0,
    boxAndPapersImpactPct: input.hasBoxAndPapers ? 12 : -10,
    annualMedianCagrPct: roundTo(annualMedianRate * 100, 2),
    series,
    horizonValuation,
    totalMedianGainPct,
    liquidityGrade,
  };
}
