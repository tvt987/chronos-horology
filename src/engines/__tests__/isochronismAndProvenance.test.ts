import { describe, expect, it } from 'vitest';
import {
  AUCTION_HORIZON_MAX_YEARS,
  HMAC_PROVENANCE_PREMIUM_MULTIPLIER,
  computeAuctionProvenanceModel,
  computeRetailAcquisitionUsd,
  resolveAuctionMetalId,
} from '../auctionProvenanceEngine';
import {
  COSC_AMPLITUDE_MIN_DEG,
  COSC_RATE_MAX_SD,
  COSC_RATE_MIN_SD,
  ISOCHRONISM_RESERVE_HOURS,
  computeBarrelArchitectureTorqueRatio,
  computeMagneticPerturbation,
  computeThermalShockEffect,
  runIsochronismSimulation,
  sampleSeriesAtHour,
} from '../isochronismEngine';

describe('72-Hour Twin-Barrel Isochronism & Mainspring Torque Engine', () => {
  it('1. maintains flat constant-force torque plateau for Twin-Barrel Remontoir vs steep Single-Barrel drop', () => {
    const twinStart = computeBarrelArchitectureTorqueRatio('twin-barrel-remontoir', 1.0);
    const twinEnd = computeBarrelArchitectureTorqueRatio('twin-barrel-remontoir', 0.0);
    const singleStart = computeBarrelArchitectureTorqueRatio('single-barrel', 1.0);
    const singleEnd = computeBarrelArchitectureTorqueRatio('single-barrel', 0.0);

    expect(twinStart - twinEnd).toBeLessThan(0.16);
    expect(singleStart - singleEnd).toBeGreaterThan(0.6);
    expect(twinEnd).toBeGreaterThan(singleEnd * 2);
  });

  it('2. models single-barrel full-wind overbank torque surge above 1.00 at 100% reserve', () => {
    expect(computeBarrelArchitectureTorqueRatio('single-barrel', 1.0)).toBeCloseTo(1.04, 2);
    expect(computeBarrelArchitectureTorqueRatio('twin-barrel-remontoir', 1.0)).toBeCloseTo(0.985, 3);
  });

  it('3. generates 25 chronological sample points spanning 0h to 72h at 3-hour intervals', () => {
    const report = runIsochronismSimulation({
      calibreId: 't01',
      barrelArchitecture: 'twin-barrel-remontoir',
      temperatureC: 23,
      magneticFieldGauss: 0,
      hairspringAlloy: 'silicon-si14',
    });

    expect(report.twinBarrelSeries).toHaveLength(25);
    expect(report.singleBarrelSeries).toHaveLength(25);
    expect(report.twinBarrelSeries[0].hour).toBe(0);
    expect(report.twinBarrelSeries[24].hour).toBe(ISOCHRONISM_RESERVE_HOURS);
    expect(report.twinBarrelSeries[0].remainingPct).toBe(100);
    expect(report.twinBarrelSeries[24].remainingPct).toBe(0);
  });

  it('4. certifies Chronos Twin-Barrel Remontoir + Silicon Si14 as COSC MASTER CERTIFIED at 23C / 0G', () => {
    const report = runIsochronismSimulation({
      calibreId: 't01',
      barrelArchitecture: 'twin-barrel-remontoir',
      temperatureC: 23,
      magneticFieldGauss: 0,
      hairspringAlloy: 'silicon-si14',
    });

    expect(report.activeSummary.coscMasterCertified).toBe(true);
    expect(report.activeSummary.statusBadge).toBe('COSC MASTER CERTIFIED');
    expect(report.activeSummary.minAmplitudeDeg).toBeGreaterThanOrEqual(275);
    expect(report.activeSummary.hoursWithinCosc).toBe(72);
    expect(report.activeSummary.rateSpreadSecPerDay).toBeLessThan(1.0);
  });

  it('5. flags Standard Single Barrel as OUT OF SPEC over full 72h discharge due to tail amplitude & rate collapse', () => {
    const report = runIsochronismSimulation({
      calibreId: 't01',
      barrelArchitecture: 'single-barrel',
      temperatureC: 23,
      magneticFieldGauss: 0,
      hairspringAlloy: 'silicon-si14',
    });

    expect(report.activeSummary.coscMasterCertified).toBe(false);
    expect(report.activeSummary.statusBadge).toBe('OUT OF SPEC');
    expect(report.activeSummary.minAmplitudeDeg).toBeLessThan(COSC_AMPLITUDE_MIN_DEG);
    expect(report.activeSummary.minRateSecPerDay).toBeLessThan(COSC_RATE_MIN_SD);
    expect(report.singleBarrelSeries[0].amplitudeDeg).toBe(315);
  });

  it('6. achieves >85% isochronism rate-spread reduction with Twin-Barrel Remontoir over Single Barrel', () => {
    const report = runIsochronismSimulation({
      calibreId: 't01',
      barrelArchitecture: 'twin-barrel-remontoir',
      temperatureC: 23,
      magneticFieldGauss: 0,
      hairspringAlloy: 'silicon-si14',
    });

    expect(report.isochronismStabilityGainPct).toBeGreaterThan(85);
    expect(report.twinBarrelSummary.rateSpreadSecPerDay).toBeLessThan(
      report.singleBarrelSummary.rateSpreadSecPerDay * 0.15,
    );
  });

  it('7. survives 15,000 Gauss MRI magnetic shock with Silicon Si14 hairspring (COSC MASTER CERTIFIED)', () => {
    const report = runIsochronismSimulation({
      calibreId: 't01',
      barrelArchitecture: 'twin-barrel-remontoir',
      temperatureC: 23,
      magneticFieldGauss: 15000,
      hairspringAlloy: 'silicon-si14',
    });

    expect(report.magneticRatePerturbationSecPerDay).toBeLessThan(1.0);
    expect(report.magneticAmplitudeLossDeg).toBeLessThan(5.0);
    expect(report.checks.magneticPass).toBe(true);
    expect(report.activeSummary.coscMasterCertified).toBe(true);
    expect(report.activeSummary.statusBadge).toBe('COSC MASTER CERTIFIED');
  });

  it('8. fails COSC decisively under 15,000 Gauss magnetic shock when using ferromagnetic Nivarox-1 hairspring', () => {
    const report = runIsochronismSimulation({
      calibreId: 't01',
      barrelArchitecture: 'twin-barrel-remontoir',
      temperatureC: 23,
      magneticFieldGauss: 15000,
      hairspringAlloy: 'nivarox-1',
    });

    expect(report.magneticRatePerturbationSecPerDay).toBeGreaterThan(20.0);
    expect(report.magneticAmplitudeLossDeg).toBeGreaterThan(60.0);
    expect(report.checks.magneticPass).toBe(false);
    expect(report.activeSummary.meanRateSecPerDay).toBeGreaterThan(COSC_RATE_MAX_SD);
    expect(report.activeSummary.coscMasterCertified).toBe(false);
    expect(report.activeSummary.statusBadge).toBe('OUT OF SPEC');
  });

  it('9. fails Nivarox-1 even at 1,000 Gauss while Silicon Si14 remains certified', () => {
    const nivarox = runIsochronismSimulation({
      calibreId: 'rattrapante',
      barrelArchitecture: 'twin-barrel-remontoir',
      temperatureC: 23,
      magneticFieldGauss: 1000,
      hairspringAlloy: 'nivarox-1',
    });
    const silicon = runIsochronismSimulation({
      calibreId: 'rattrapante',
      barrelArchitecture: 'twin-barrel-remontoir',
      temperatureC: 23,
      magneticFieldGauss: 1000,
      hairspringAlloy: 'silicon-si14',
    });

    expect(nivarox.activeSummary.coscMasterCertified).toBe(false);
    expect(silicon.activeSummary.coscMasterCertified).toBe(true);
  });

  it('10. models COSC thermal shock across 8C cold and 38C tropical chambers with lower drift for Silicon', () => {
    const coldSi = computeThermalShockEffect('silicon-si14', 8);
    const hotSi = computeThermalShockEffect('silicon-si14', 38);
    const coldNiv = computeThermalShockEffect('nivarox-1', 8);
    const hotNiv = computeThermalShockEffect('nivarox-1', 38);

    expect(coldSi.rateDriftSecPerDay).toBeLessThan(0);
    expect(hotSi.rateDriftSecPerDay).toBeGreaterThan(0);
    expect(coldSi.amplitudeAdjustmentDeg).toBeLessThan(0);
    expect(Math.abs(hotSi.rateDriftSecPerDay)).toBeLessThan(Math.abs(hotNiv.rateDriftSecPerDay));
    expect(Math.abs(coldSi.rateDriftSecPerDay)).toBeLessThan(Math.abs(coldNiv.rateDriftSecPerDay));
  });

  it('11. maintains COSC MASTER CERTIFIED for Twin-Barrel Silicon across extreme 8C and 38C + 15,000 Gauss', () => {
    const arcticMri = runIsochronismSimulation({
      calibreId: 'perpetual',
      barrelArchitecture: 'twin-barrel-remontoir',
      temperatureC: 8,
      magneticFieldGauss: 15000,
      hairspringAlloy: 'silicon-si14',
    });
    const desertMri = runIsochronismSimulation({
      calibreId: 'perpetual',
      barrelArchitecture: 'twin-barrel-remontoir',
      temperatureC: 38,
      magneticFieldGauss: 15000,
      hairspringAlloy: 'silicon-si14',
    });

    expect(arcticMri.activeSummary.coscMasterCertified).toBe(true);
    expect(desertMri.activeSummary.coscMasterCertified).toBe(true);
    expect(desertMri.activeSummary.meanRateSecPerDay).toBeGreaterThan(
      arcticMri.activeSummary.meanRateSecPerDay,
    );
  });

  it('12. computes zero magnetic perturbation for both alloys at 0 Gauss ambient field', () => {
    expect(computeMagneticPerturbation('silicon-si14', 0)).toEqual({
      rateDriftSecPerDay: 0,
      amplitudeLossDeg: 0,
    });
    expect(computeMagneticPerturbation('nivarox-1', 0)).toEqual({
      rateDriftSecPerDay: 0,
      amplitudeLossDeg: 0,
    });
  });

  it('13. interpolates intermediate inspection hours accurately with sampleSeriesAtHour', () => {
    const report = runIsochronismSimulation({
      calibreId: 't01',
      barrelArchitecture: 'twin-barrel-remontoir',
      temperatureC: 23,
      magneticFieldGauss: 0,
      hairspringAlloy: 'silicon-si14',
      inspectionHour: 40,
    });

    const p39 = sampleSeriesAtHour(report.twinBarrelSeries, 39);
    const p40 = sampleSeriesAtHour(report.twinBarrelSeries, 40.5);
    const p42 = sampleSeriesAtHour(report.twinBarrelSeries, 42);

    expect(p40.hour).toBe(40.5);
    expect(p40.torqueNmm).toBeLessThanOrEqual(p39.torqueNmm);
    expect(p40.torqueNmm).toBeGreaterThanOrEqual(p42.torqueNmm);
    expect(p40.withinCoscCorridor).toBe(true);
  });

  it('14. clamps out-of-range inspection hours and handles empty series safely', () => {
    const report = runIsochronismSimulation({
      calibreId: 't01',
      barrelArchitecture: 'twin-barrel-remontoir',
      temperatureC: 23,
      magneticFieldGauss: 0,
      hairspringAlloy: 'silicon-si14',
      inspectionHour: 120,
    });
    expect(report.inspectionHour).toBe(72);

    const empty = sampleSeriesAtHour([], 36);
    expect(empty.torqueNmm).toBe(0);
    expect(empty.withinCoscCorridor).toBe(false);
  });
});

describe('Secondary-Market Provenance & 15-Year Auction Valuation Engine', () => {
  it('15. produces 16 chronological data points spanning Year 0 through Year 15', () => {
    const report = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'rose-gold',
      editionSize: 25,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });

    expect(report.series).toHaveLength(AUCTION_HORIZON_MAX_YEARS + 1);
    expect(report.series[0].year).toBe(0);
    expect(report.series[15].year).toBe(15);
    expect(report.horizonValuation.year).toBe(15);
  });

  it('16. enforces strict P10 < P50 < P90 valuation ordering for every projection year 1..15', () => {
    const report = computeAuctionProvenanceModel({
      calibreId: 'perpetual',
      caseMetal: 'platinum',
      editionSize: 12,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });

    for (let yr = 1; yr <= 15; yr += 1) {
      const pt = report.series[yr];
      expect(pt.p10ConservativeUsd).toBeLessThan(pt.p50MedianUsd);
      expect(pt.p50MedianUsd).toBeLessThan(pt.p90TrophyUsd);
      expect(pt.p50MedianUsd).toBeGreaterThan(report.series[yr - 1].p50MedianUsd);
    }
  });

  it('17. applies exact +18% provenance premium when HMAC Service History continuity is active', () => {
    const baseInput = {
      calibreId: 't01' as const,
      caseMetal: 'rose-gold' as const,
      editionSize: 25 as const,
      auctionHouse: 'phillips-geneva' as const,
      hasBoxAndPapers: true,
      horizonYears: 10,
    };

    const withoutHmac = computeAuctionProvenanceModel({
      ...baseInput,
      hasHmacServiceHistory: false,
    });
    const withHmac = computeAuctionProvenanceModel({
      ...baseInput,
      hasHmacServiceHistory: true,
    });

    expect(withHmac.hmacPremiumPct).toBe(18);
    expect(withoutHmac.hmacPremiumPct).toBe(0);
    const ratio = withHmac.horizonValuation.p50MedianUsd / withoutHmac.horizonValuation.p50MedianUsd;
    expect(ratio).toBeCloseTo(HMAC_PROVENANCE_PREMIUM_MULTIPLIER, 3);
  });

  it('18. rewards rarer case metals monotonically: 950 Platinum > 18K Rose Gold > Grade 5 Titanium', () => {
    const ti = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'titanium',
      editionSize: 25,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });
    const rg = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'rose-gold',
      editionSize: 25,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });
    const pt = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'platinum',
      editionSize: 25,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });

    expect(pt.horizonValuation.p50MedianUsd).toBeGreaterThan(rg.horizonValuation.p50MedianUsd);
    expect(rg.horizonValuation.p50MedianUsd).toBeGreaterThan(ti.horizonValuation.p50MedianUsd);
    expect(pt.annualMedianCagrPct).toBeGreaterThan(rg.annualMedianCagrPct);
    expect(rg.annualMedianCagrPct).toBeGreaterThan(ti.annualMedianCagrPct);
  });

  it('19. rewards production scarcity monotonically: Edition of 12 > Edition of 25 > Edition of 50', () => {
    const e12 = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'platinum',
      editionSize: 12,
      auctionHouse: 'christies-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });
    const e25 = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'platinum',
      editionSize: 25,
      auctionHouse: 'christies-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });
    const e50 = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'platinum',
      editionSize: 50,
      auctionHouse: 'christies-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });

    expect(e12.horizonValuation.p50MedianUsd).toBeGreaterThan(e25.horizonValuation.p50MedianUsd);
    expect(e25.horizonValuation.p50MedianUsd).toBeGreaterThan(e50.horizonValuation.p50MedianUsd);
  });

  it('20. penalizes missing Box & Papers relative to complete full-set collector presentation', () => {
    const fullSet = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'rose-gold',
      editionSize: 25,
      auctionHouse: 'sothebys-fine-watches',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: false,
      horizonYears: 12,
    });
    const nakedWatch = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'rose-gold',
      editionSize: 25,
      auctionHouse: 'sothebys-fine-watches',
      hasBoxAndPapers: false,
      hasHmacServiceHistory: false,
      horizonYears: 12,
    });

    expect(fullSet.boxAndPapersImpactPct).toBe(12);
    expect(nakedWatch.boxAndPapersImpactPct).toBe(-10);
    expect(fullSet.horizonValuation.p50MedianUsd).toBeGreaterThan(
      nakedWatch.horizonValuation.p50MedianUsd * 1.2,
    );
  });

  it('21. ranks auction house realization index: Phillips Geneva > Christies > Sothebys', () => {
    const phillips = computeAuctionProvenanceModel({
      calibreId: 'rattrapante',
      caseMetal: 'rose-gold',
      editionSize: 25,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 10,
    });
    const christies = computeAuctionProvenanceModel({
      calibreId: 'rattrapante',
      caseMetal: 'rose-gold',
      editionSize: 25,
      auctionHouse: 'christies-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 10,
    });
    const sothebys = computeAuctionProvenanceModel({
      calibreId: 'rattrapante',
      caseMetal: 'rose-gold',
      editionSize: 25,
      auctionHouse: 'sothebys-fine-watches',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 10,
    });

    expect(phillips.horizonValuation.p50MedianUsd).toBeGreaterThan(
      christies.horizonValuation.p50MedianUsd,
    );
    expect(christies.horizonValuation.p50MedianUsd).toBeGreaterThan(
      sothebys.horizonValuation.p50MedianUsd,
    );
  });

  it('22. assigns TROPHY MUSEUM TIER only for Platinum Edition of 12 with Box & Papers and HMAC', () => {
    const trophy = computeAuctionProvenanceModel({
      calibreId: 'perpetual',
      caseMetal: 'platinum',
      editionSize: 12,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });
    const blueChip = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'rose-gold',
      editionSize: 25,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });
    const standard = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'titanium',
      editionSize: 50,
      auctionHouse: 'sothebys-fine-watches',
      hasBoxAndPapers: false,
      hasHmacServiceHistory: false,
      horizonYears: 5,
    });

    expect(trophy.liquidityGrade).toBe('TROPHY MUSEUM TIER');
    expect(blueChip.liquidityGrade).toBe('BLUE-CHIP COLLECTOR');
    expect(standard.liquidityGrade).toBe('ESTABLISHED SECONDARY');
  });

  it('23. clamps horizonYears cleanly to [1, 15]', () => {
    const low = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'titanium',
      editionSize: 50,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: -5,
    });
    const high = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'titanium',
      editionSize: 50,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 99,
    });

    expect(low.horizonYears).toBe(1);
    expect(low.horizonValuation.year).toBe(1);
    expect(high.horizonYears).toBe(15);
    expect(high.horizonValuation.year).toBe(15);
  });

  it('24. resolves configurator CaseMetalId safely onto headline auction metals', () => {
    expect(resolveAuctionMetalId('platinum')).toBe('platinum');
    expect(resolveAuctionMetalId('rose-gold')).toBe('rose-gold');
    expect(resolveAuctionMetalId('titanium')).toBe('titanium');
    expect(resolveAuctionMetalId('forged-carbon')).toBe('titanium');
  });

  it('25. reflects calibre complication CAGR bonus: Perpetual > Rattrapante > Tourbillon T-01', () => {
    const t01 = computeAuctionProvenanceModel({
      calibreId: 't01',
      caseMetal: 'rose-gold',
      editionSize: 25,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });
    const ratt = computeAuctionProvenanceModel({
      calibreId: 'rattrapante',
      caseMetal: 'rose-gold',
      editionSize: 25,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });
    const perp = computeAuctionProvenanceModel({
      calibreId: 'perpetual',
      caseMetal: 'rose-gold',
      editionSize: 25,
      auctionHouse: 'phillips-geneva',
      hasBoxAndPapers: true,
      hasHmacServiceHistory: true,
      horizonYears: 15,
    });

    expect(perp.annualMedianCagrPct).toBeGreaterThan(ratt.annualMedianCagrPct);
    expect(ratt.annualMedianCagrPct).toBeGreaterThan(t01.annualMedianCagrPct);
    expect(perp.retailPriceUsd).toBeGreaterThan(t01.retailPriceUsd);
  });

  it('26. computes authentic USD retail acquisition baseline matching horologyCatalog VND exchange rate', () => {
    const t01Rose = computeRetailAcquisitionUsd('t01', 'rose-gold');
    const t01Ti = computeRetailAcquisitionUsd('t01', 'titanium');
    const t01Pt = computeRetailAcquisitionUsd('t01', 'platinum');

    expect(t01Rose).toBe(Math.round(2_480_000_000 / 25300));
    expect(t01Ti).toBeLessThan(t01Rose);
    expect(t01Pt).toBeGreaterThan(t01Rose);
  });
});
