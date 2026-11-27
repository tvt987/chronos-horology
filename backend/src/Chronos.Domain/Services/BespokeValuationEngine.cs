using System.Text.RegularExpressions;
using Chronos.Domain.Catalog;
using Chronos.Domain.Models;

namespace Chronos.Domain.Services;

public interface IBespokeValuationEngine
{
    string SanitizeEngraving(string? raw);
    CommissionQuoteResponse ComputeQuote(CommissionQuoteRequest request);
}

public sealed partial class BespokeValuationEngine : IBespokeValuationEngine
{
    [GeneratedRegex("<[^>]*>", RegexOptions.Compiled)]
    private static partial Regex HtmlTagRegex();

    [GeneratedRegex("[^A-Z0-9 .\\-/&']", RegexOptions.Compiled)]
    private static partial Regex AllowedEngravingRegex();

    [GeneratedRegex("\\s{2,}", RegexOptions.Compiled)]
    private static partial Regex MultiSpaceRegex();

    public string SanitizeEngraving(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return string.Empty;
        }

        var withoutHtml = HtmlTagRegex().Replace(raw, string.Empty);
        var upper = withoutHtml.ToUpperInvariant();
        var cleaned = AllowedEngravingRegex().Replace(upper, string.Empty);
        var collapsed = MultiSpaceRegex().Replace(cleaned, " ").Trim();
        return collapsed.Length > HorologyCatalog.EngravingMaxLength
            ? collapsed[..HorologyCatalog.EngravingMaxLength]
            : collapsed;
    }

    public CommissionQuoteResponse ComputeQuote(CommissionQuoteRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (!HorologyCatalog.Calibres.TryGetValue(request.CalibreId ?? string.Empty, out var calibre))
        {
            throw new ArgumentException($"Unknown calibreId '{request.CalibreId}'. Supported: t01, rattrapante, perpetual.", nameof(request));
        }

        if (!HorologyCatalog.CaseMetals.TryGetValue(request.CaseMetalId ?? string.Empty, out var metal))
        {
            throw new ArgumentException($"Unknown caseMetalId '{request.CaseMetalId}'. Supported: rose-gold, titanium, forged-carbon, platinum.", nameof(request));
        }

        if (!HorologyCatalog.DialFinishes.TryGetValue(request.DialFinishId ?? string.Empty, out var dial))
        {
            throw new ArgumentException($"Unknown dialFinishId '{request.DialFinishId}'. Supported: obsidian, geneva, midnight, champagne.", nameof(request));
        }

        if (!HorologyCatalog.Straps.TryGetValue(request.StrapId ?? string.Empty, out var strap))
        {
            throw new ArgumentException($"Unknown strapId '{request.StrapId}'. Supported: alligator, fkm-rubber, ti-bracelet, alcantara.", nameof(request));
        }

        var engraving = SanitizeEngraving(request.Engraving);
        var engravingFee = engraving.Length > 0 ? HorologyCatalog.EngravingFeeVnd : 0L;

        var totalVnd = Math.Max(
            100_000_000L,
            calibre.BasePriceVnd
                + metal.PriceDeltaVnd
                + dial.PriceDeltaVnd
                + strap.PriceDeltaVnd
                + engravingFee
        );
        var totalUsd = (long)Math.Round(totalVnd / (double)HorologyCatalog.UsdExchangeRate, MidpointRounding.AwayFromZero);

        return new CommissionQuoteResponse(
            CalibreCode: calibre.Code,
            CalibreName: calibre.Name,
            CaseMetal: metal.Name,
            DialFinish: dial.Name,
            Strap: strap.Name,
            SanitizedEngraving: engraving,
            BaseVnd: calibre.BasePriceVnd,
            CaseDeltaVnd: metal.PriceDeltaVnd,
            DialDeltaVnd: dial.PriceDeltaVnd,
            StrapDeltaVnd: strap.PriceDeltaVnd,
            EngravingFeeVnd: engravingFee,
            TotalVnd: totalVnd,
            TotalUsd: totalUsd,
            CollectorDepositVnd: HorologyCatalog.CollectorDepositVnd,
            EnterpriseLicenseVnd: HorologyCatalog.EnterpriseLicenseVnd,
            QuotedAtUtc: DateTimeOffset.UtcNow
        );
    }
}
