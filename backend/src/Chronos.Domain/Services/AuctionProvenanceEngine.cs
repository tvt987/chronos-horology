using Chronos.Domain.Catalog;
using Chronos.Domain.Models;

namespace Chronos.Domain.Services;

public interface IAuctionProvenanceEngine
{
    ProvenanceValuationResponse Evaluate(
        ProvenanceValuationRequest request,
        PassportVerifyResponse? passportVerification = null);
}

public sealed class AuctionProvenanceEngine : IAuctionProvenanceEngine
{
    public const int MinHorizonYears = 1;
    public const int MaxHorizonYears = 15;
    public const double HmacProvenancePremiumMultiplier = 1.18;
    public const double BoxPapersFullMultiplier = 1.12;
    public const double BoxPapersMissingMultiplier = 0.90;

    private sealed record MetalProfile(double BaseCagr, double MetalAuctionPremium, double Volatility);
    private sealed record ScarcityProfile(double CagrBonus, double InitialFactor, double VolatilityAddon);
    private sealed record HouseProfile(string Label, double HouseMultiplier);

    private static readonly IReadOnlyDictionary<string, MetalProfile> MetalProfiles =
        new Dictionary<string, MetalProfile>(StringComparer.OrdinalIgnoreCase)
        {
            ["titanium"] = new(0.052, 1.00, 0.032),
            ["rose-gold"] = new(0.068, 1.06, 0.036),
            ["platinum"] = new(0.089, 1.15, 0.042),
        };

    private static readonly IReadOnlyDictionary<int, ScarcityProfile> ScarcityProfiles =
        new Dictionary<int, ScarcityProfile>
        {
            [12] = new(0.034, 1.14, 0.014),
            [25] = new(0.018, 1.06, 0.008),
            [50] = new(0.004, 0.98, 0.004),
        };

    private static readonly IReadOnlyDictionary<string, HouseProfile> HouseProfiles =
        new Dictionary<string, HouseProfile>(StringComparer.OrdinalIgnoreCase)
        {
            ["phillips-geneva"] = new("Phillips Geneva Watch Auction", 1.07),
            ["christies-geneva"] = new("Christie's Rare Watches Geneva", 1.03),
            ["sothebys-fine-watches"] = new("Sotheby's Important Watches", 1.01),
        };

    private static double RoundTo(double val, int decimals) =>
        Math.Round(val, decimals, MidpointRounding.AwayFromZero);

    private static double ResolveCalibreBonus(string calibreId) =>
        calibreId.ToLowerInvariant() switch
        {
            "rattrapante" => 0.010,
            "perpetual" => 0.015,
            _ => 0.000,
        };

    public ProvenanceValuationResponse Evaluate(
        ProvenanceValuationRequest request,
        PassportVerifyResponse? passportVerification = null)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (string.IsNullOrWhiteSpace(request.CalibreId) || !HorologyCatalog.Calibres.TryGetValue(request.CalibreId, out var calibre))
        {
            throw new ArgumentException($"Unknown calibreId '{request.CalibreId}'. Supported: t01, rattrapante, perpetual.", nameof(request));
        }

        var metalKey = (request.CaseMetalId ?? string.Empty).Trim().ToLowerInvariant();
        if (!MetalProfiles.TryGetValue(metalKey, out var metalProfile) || !HorologyCatalog.CaseMetals.TryGetValue(metalKey, out var metalOption))
        {
            throw new ArgumentException($"Unsupported auction caseMetalId '{request.CaseMetalId}'. Supported: titanium, rose-gold, platinum.", nameof(request));
        }

        if (!ScarcityProfiles.TryGetValue(request.EditionSize, out var scarcityProfile))
        {
            throw new ArgumentException($"Unsupported editionSize '{request.EditionSize}'. Supported: 12, 25, 50.", nameof(request));
        }

        var houseKey = (request.AuctionHouse ?? string.Empty).Trim().ToLowerInvariant();
        if (!HouseProfiles.TryGetValue(houseKey, out var houseProfile))
        {
            throw new ArgumentException($"Unknown auctionHouse '{request.AuctionHouse}'. Supported: phillips-geneva, christies-geneva, sothebys-fine-watches.", nameof(request));
        }

        if (request.HorizonYears is < MinHorizonYears or > MaxHorizonYears)
        {
            throw new ArgumentException($"horizonYears must be between {MinHorizonYears} and {MaxHorizonYears}.", nameof(request));
        }

        // If a cryptographic Authenticity Passport payload was submitted, its HMAC-SHA256 verification
        // authoritatively gates the +18% provenance service-history premium.
        bool hmacPassportVerified;
        bool hmacApplied;
        string passportStatus;
        bool recordedInLedger;

        if (passportVerification is not null)
        {
            hmacPassportVerified = passportVerification.Valid;
            hmacApplied = passportVerification.Valid;
            passportStatus = passportVerification.Status;
            recordedInLedger = passportVerification.RecordedInVaultLedger;
        }
        else
        {
            hmacPassportVerified = false;
            hmacApplied = request.HasHmacServiceHistory;
            passportStatus = request.HasHmacServiceHistory ? "SIMULATED_HMAC_CONTINUITY" : "NO_HMAC_SERVICE_HISTORY";
            recordedInLedger = false;
        }

        var retailVnd = calibre.BasePriceVnd + metalOption.PriceDeltaVnd;
        var retailPriceUsd = (long)Math.Round(retailVnd / (double)HorologyCatalog.UsdExchangeRate, MidpointRounding.AwayFromZero);

        var boxPapersFactor = request.HasBoxAndPapers ? BoxPapersFullMultiplier : BoxPapersMissingMultiplier;
        var hmacFactor = hmacApplied ? HmacProvenancePremiumMultiplier : 1.0;
        var provenanceMultiplier = RoundTo(boxPapersFactor * hmacFactor, 4);

        var secondaryDayZeroBase =
            retailPriceUsd
            * metalProfile.MetalAuctionPremium
            * scarcityProfile.InitialFactor
            * houseProfile.HouseMultiplier
            * boxPapersFactor
            * hmacFactor;

        var annualMedianRate = metalProfile.BaseCagr + scarcityProfile.CagrBonus + ResolveCalibreBonus(calibre.Id);
        var mu = Math.Log(1.0 + annualMedianRate);
        var sigma = metalProfile.Volatility + scarcityProfile.VolatilityAddon;

        var series = new List<AuctionValuationPoint>(MaxHorizonYears + 1);
        for (var year = 0; year <= MaxHorizonYears; year++)
        {
            if (year == 0)
            {
                var baseUsd = (long)Math.Round(secondaryDayZeroBase, MidpointRounding.AwayFromZero);
                series.Add(new AuctionValuationPoint(0, baseUsd, baseUsd, baseUsd));
                continue;
            }

            var sqrtT = Math.Sqrt(year);
            var p50 = (long)Math.Round(secondaryDayZeroBase * Math.Exp(mu * year), MidpointRounding.AwayFromZero);
            var p10 = (long)Math.Round(
                secondaryDayZeroBase * Math.Exp((mu - 0.52 * sigma) * year - 0.68 * sigma * sqrtT),
                MidpointRounding.AwayFromZero
            );
            var p90 = (long)Math.Round(
                secondaryDayZeroBase * Math.Exp((mu + 0.50 * sigma) * year + 0.82 * sigma * sqrtT),
                MidpointRounding.AwayFromZero
            );

            series.Add(new AuctionValuationPoint(
                Year: year,
                P10ConservativeUsd: Math.Min(p10, p50 - 1),
                P50MedianUsd: p50,
                P90TrophyUsd: Math.Max(p90, p50 + 1)
            ));
        }

        var horizonValuation = series[request.HorizonYears];
        var totalMedianGainPct = RoundTo(((horizonValuation.P50MedianUsd - retailPriceUsd) / (double)retailPriceUsd) * 100.0, 1);

        var liquidityGrade = request.EditionSize == 12 && request.HasBoxAndPapers && hmacApplied && metalKey == "platinum"
            ? "TROPHY MUSEUM TIER"
            : hmacApplied && request.HasBoxAndPapers
                ? "BLUE-CHIP COLLECTOR"
                : "ESTABLISHED SECONDARY";

        return new ProvenanceValuationResponse(
            CalibreId: calibre.Id,
            CalibreCode: calibre.Code,
            CaseMetalId: metalKey,
            EditionSize: request.EditionSize,
            AuctionHouse: houseKey,
            AuctionHouseLabel: houseProfile.Label,
            HasBoxAndPapers: request.HasBoxAndPapers,
            HmacServiceHistoryApplied: hmacApplied,
            HmacPassportVerified: hmacPassportVerified,
            PassportVerificationStatus: passportStatus,
            RecordedInVaultLedger: recordedInLedger,
            HorizonYears: request.HorizonYears,
            RetailPriceUsd: retailPriceUsd,
            ProvenanceMultiplier: provenanceMultiplier,
            HmacPremiumPct: hmacApplied ? 18 : 0,
            BoxAndPapersImpactPct: request.HasBoxAndPapers ? 12 : -10,
            AnnualMedianCagrPct: RoundTo(annualMedianRate * 100.0, 2),
            Series: series,
            HorizonValuation: horizonValuation,
            TotalMedianGainPct: totalMedianGainPct,
            LiquidityGrade: liquidityGrade,
            EvaluatedAtUtc: DateTimeOffset.UtcNow
        );
    }
}
