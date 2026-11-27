using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Chronos.Domain.Catalog;
using Chronos.Domain.Models;
using Chronos.Domain.Services;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Chronos.VaultApi.Tests;

public sealed class VaultApiTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public VaultApiTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task T01_HealthEndpoint_ReturnsHealthyMetadataAndSecurityHeaders()
    {
        var response = await _client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("strict-origin-when-cross-origin", response.Headers.GetValues("Referrer-Policy").Single());

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("healthy", doc.RootElement.GetProperty("status").GetString());
        Assert.Equal("chronos-vault-api", doc.RootElement.GetProperty("service").GetString());
        Assert.Equal("2.0.0", doc.RootElement.GetProperty("version").GetString());
        Assert.Contains(".NET", doc.RootElement.GetProperty("runtime").GetString());
    }

    [Fact]
    public async Task T02_CommissionQuote_ComputesDefaultT01RoseGoldWithEngravingAccurately()
    {
        var req = new CommissionQuoteRequest("t01", "rose-gold", "obsidian", "alligator", "MAISON CHRONOS 2026");

        var response = await _client.PostAsJsonAsync("/api/v1/commissions/quote", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var quote = await response.Content.ReadFromJsonAsync<CommissionQuoteResponse>(JsonOptions);
        Assert.NotNull(quote);
        Assert.Equal("CAL. CHR-T01", quote.CalibreCode);
        Assert.Equal(2_480_000_000L, quote.BaseVnd);
        Assert.Equal(HorologyCatalog.EngravingFeeVnd, quote.EngravingFeeVnd);
        Assert.Equal(2_495_000_000L, quote.TotalVnd);
        Assert.Equal(HorologyCatalog.EnterpriseLicenseVnd, quote.EnterpriseLicenseVnd);
        Assert.Equal(HorologyCatalog.CollectorDepositVnd, quote.CollectorDepositVnd);
    }

    [Fact]
    public async Task T03_CommissionQuote_WaivesEngravingFeeWhenBlankAndStripsHtmlPayloads()
    {
        var blankResp = await _client.PostAsJsonAsync(
            "/api/v1/commissions/quote",
            new CommissionQuoteRequest("t01", "rose-gold", "obsidian", "alligator", "   ")
        );
        var blankQuote = await blankResp.Content.ReadFromJsonAsync<CommissionQuoteResponse>(JsonOptions);
        Assert.NotNull(blankQuote);
        Assert.Equal(0L, blankQuote.EngravingFeeVnd);
        Assert.Equal(string.Empty, blankQuote.SanitizedEngraving);

        var xssResp = await _client.PostAsJsonAsync(
            "/api/v1/commissions/quote",
            new CommissionQuoteRequest("t01", "rose-gold", "obsidian", "alligator", "<script>alert(1)</script>geneve")
        );
        var xssQuote = await xssResp.Content.ReadFromJsonAsync<CommissionQuoteResponse>(JsonOptions);
        Assert.NotNull(xssQuote);
        Assert.Equal("ALERT1GENEVE", xssQuote.SanitizedEngraving);
        Assert.DoesNotContain("<", xssQuote.SanitizedEngraving);
    }

    [Fact]
    public async Task T04_CommissionQuote_AppliesPlatinumAndPerpetualAndBraceletDeltasAccurately()
    {
        var req = new CommissionQuoteRequest("perpetual", "platinum", "champagne", "ti-bracelet", "GENEVE 2026");

        var response = await _client.PostAsJsonAsync("/api/v1/commissions/quote", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var quote = await response.Content.ReadFromJsonAsync<CommissionQuoteResponse>(JsonOptions);
        Assert.NotNull(quote);
        Assert.Equal(3_690_000_000L, quote.BaseVnd);
        Assert.Equal(460_000_000L, quote.CaseDeltaVnd);
        Assert.Equal(110_000_000L, quote.DialDeltaVnd);
        Assert.Equal(145_000_000L, quote.StrapDeltaVnd);
        Assert.Equal(15_000_000L, quote.EngravingFeeVnd);
        Assert.Equal(4_420_000_000L, quote.TotalVnd);
    }

    [Fact]
    public async Task T05_CommissionQuote_AppliesTitaniumAndRubberNegativeDeltasAccurately()
    {
        var req = new CommissionQuoteRequest("t01", "titanium", "obsidian", "fkm-rubber", "");

        var response = await _client.PostAsJsonAsync("/api/v1/commissions/quote", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var quote = await response.Content.ReadFromJsonAsync<CommissionQuoteResponse>(JsonOptions);
        Assert.NotNull(quote);
        Assert.Equal(-120_000_000L, quote.CaseDeltaVnd);
        Assert.Equal(-25_000_000L, quote.StrapDeltaVnd);
        Assert.Equal(2_335_000_000L, quote.TotalVnd);
    }

    [Fact]
    public async Task T06_CommissionQuote_ReturnsBadRequestForUnknownCalibreOrMetal()
    {
        var badCal = await _client.PostAsJsonAsync(
            "/api/v1/commissions/quote",
            new CommissionQuoteRequest("invalid-calibre", "rose-gold", "obsidian", "alligator", "")
        );
        Assert.Equal(HttpStatusCode.BadRequest, badCal.StatusCode);

        var badMetal = await _client.PostAsJsonAsync(
            "/api/v1/commissions/quote",
            new CommissionQuoteRequest("t01", "unobtanium", "obsidian", "alligator", "")
        );
        Assert.Equal(HttpStatusCode.BadRequest, badMetal.StatusCode);
    }

    [Fact]
    public async Task T07_TimegrapherLab_CertifiesFactoryT01AsCoscPassAndGenevaSealMaster()
    {
        var req = new TimegrapherLabRequest("t01", 0.0, 0.1, 52.0, "DU", 64.0, 23);

        var response = await _client.PostAsJsonAsync("/api/v1/lab/timegrapher", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var reading = await response.Content.ReadFromJsonAsync<TimegrapherLabResponse>(JsonOptions);
        Assert.NotNull(reading);
        Assert.True(reading.CoscPass);
        Assert.True(reading.CoscRatePass);
        Assert.True(reading.CoscAmplitudePass);
        Assert.True(reading.CoscBeatErrorPass);
        Assert.Equal("GENEVA SEAL MASTER", reading.GradeLabel);
        Assert.InRange(reading.AmplitudeDeg, 270.0, 315.0);
        Assert.Equal(6, reading.SixPositionAudit.Positions.Count);
        Assert.True(reading.SixPositionAudit.CoscCertified);
    }

    [Fact]
    public async Task T08_TimegrapherLab_FailsCoscWhenRegulatorExceedsPlusSixSecondsPerDay()
    {
        var req = new TimegrapherLabRequest("t01", 8.5, 0.1, 52.0, "DU", 64.0, 23);

        var response = await _client.PostAsJsonAsync("/api/v1/lab/timegrapher", req);
        var reading = await response.Content.ReadFromJsonAsync<TimegrapherLabResponse>(JsonOptions);

        Assert.NotNull(reading);
        Assert.True(reading.EffectiveRateSecPerDay > 6.0);
        Assert.False(reading.CoscRatePass);
        Assert.False(reading.CoscPass);
        Assert.Equal("NEEDS REGULATION", reading.GradeLabel);
        Assert.True(reading.SlopePxPerSec > 0);
    }

    [Fact]
    public async Task T09_TimegrapherLab_FailsCoscWhenRegulatorDropsBelowMinusFourSecondsPerDay()
    {
        var req = new TimegrapherLabRequest("t01", -8.0, 0.1, 52.0, "DU", 64.0, 23);

        var response = await _client.PostAsJsonAsync("/api/v1/lab/timegrapher", req);
        var reading = await response.Content.ReadFromJsonAsync<TimegrapherLabResponse>(JsonOptions);

        Assert.NotNull(reading);
        Assert.True(reading.EffectiveRateSecPerDay < -4.0);
        Assert.False(reading.CoscRatePass);
        Assert.False(reading.CoscPass);
        Assert.True(reading.SlopePxPerSec < 0);
    }

    [Fact]
    public async Task T10_TimegrapherLab_FailsCoscWhenBeatErrorExceedsPointSixMilliseconds()
    {
        var req = new TimegrapherLabRequest("t01", 0.0, 0.75, 52.0, "DU", 64.0, 23);

        var response = await _client.PostAsJsonAsync("/api/v1/lab/timegrapher", req);
        var reading = await response.Content.ReadFromJsonAsync<TimegrapherLabResponse>(JsonOptions);

        Assert.NotNull(reading);
        Assert.Equal(0.75, reading.BeatErrorMs);
        Assert.False(reading.CoscBeatErrorPass);
        Assert.False(reading.CoscPass);
        Assert.True(reading.LineSeparationPx >= 18.0);
    }

    [Fact]
    public async Task T11_TimegrapherLab_FailsCoscWhenPowerReserveIsExhausted()
    {
        var req = new TimegrapherLabRequest("t01", 0.0, 0.1, 52.0, "DU", 0.0, 23);

        var response = await _client.PostAsJsonAsync("/api/v1/lab/timegrapher", req);
        var reading = await response.Content.ReadFromJsonAsync<TimegrapherLabResponse>(JsonOptions);

        Assert.NotNull(reading);
        Assert.Equal(0.0, reading.AmplitudeDeg);
        Assert.False(reading.CoscAmplitudePass);
        Assert.False(reading.CoscPass);
        Assert.False(reading.SixPositionAudit.CoscCertified);
    }

    [Fact]
    public async Task T12_TimegrapherLab_ScalesAmplitudeWithLiftAngleAndComputes5HzBeatPeriod()
    {
        var lowLift = await (await _client.PostAsJsonAsync(
            "/api/v1/lab/timegrapher",
            new TimegrapherLabRequest("rattrapante", 0.0, 0.1, 48.0, "CD", 45.0, 23)
        )).Content.ReadFromJsonAsync<TimegrapherLabResponse>(JsonOptions);

        var highLift = await (await _client.PostAsJsonAsync(
            "/api/v1/lab/timegrapher",
            new TimegrapherLabRequest("rattrapante", 0.0, 0.1, 55.0, "CD", 45.0, 23)
        )).Content.ReadFromJsonAsync<TimegrapherLabResponse>(JsonOptions);

        Assert.NotNull(lowLift);
        Assert.NotNull(highLift);
        Assert.Equal(36_000, lowLift.FrequencyVph);
        Assert.Equal(100.0, lowLift.BeatPeriodMs);
        Assert.True(highLift.AmplitudeDeg > lowLift.AmplitudeDeg);
    }

    [Fact]
    public async Task T13_TimegrapherLab_RejectsUnknownPositionWithBadRequest()
    {
        var resp = await _client.PostAsJsonAsync(
            "/api/v1/lab/timegrapher",
            new TimegrapherLabRequest("t01", 0.0, 0.1, 52.0, "INVALID", 64.0, 23)
        );
        Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
    }

    [Fact]
    public async Task T14_PassportIssue_ReturnsSignedHmacSha256PassportWithUniqueSerial()
    {
        var req = new PassportIssueRequest("t01", "rose-gold", "geneva", "alligator", "GENEVE COLLECTOR", null);

        var response = await _client.PostAsJsonAsync("/api/v1/passports/issue", req);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var passport = await response.Content.ReadFromJsonAsync<AuthenticityPassport>(JsonOptions);
        Assert.NotNull(passport);
        Assert.StartsWith("CHR-2026-", passport.SerialNumber);
        Assert.Equal(64, passport.PayloadDigestSha256.Length);
        Assert.Equal(64, passport.HmacSha256Signature.Length);
        Assert.True(passport.CoscCertified);
        Assert.Equal("GENEVE COLLECTOR", passport.Engraving);
    }

    [Fact]
    public async Task T15_PassportVerify_ValidatesUntamperedIssuedPassportAsAuthentic()
    {
        var issueResp = await _client.PostAsJsonAsync(
            "/api/v1/passports/issue",
            new PassportIssueRequest("perpetual", "platinum", "midnight", "ti-bracelet", "VAULT PIECE 01", "CHR-2026-8801")
        );
        var passport = await issueResp.Content.ReadFromJsonAsync<AuthenticityPassport>(JsonOptions);
        Assert.NotNull(passport);

        var verifyReq = new PassportVerifyRequest(
            passport.SerialNumber,
            passport.CalibreId,
            passport.CalibreCode,
            passport.CaseMetalId,
            passport.DialFinishId,
            passport.StrapId,
            passport.Engraving,
            passport.CoscCertified,
            passport.CoscMeanDailyRate,
            passport.ValuationVnd,
            passport.IssuedAtUtc,
            passport.HmacSha256Signature
        );

        var verifyResp = await _client.PostAsJsonAsync("/api/v1/passports/verify", verifyReq);
        Assert.Equal(HttpStatusCode.OK, verifyResp.StatusCode);

        var result = await verifyResp.Content.ReadFromJsonAsync<PassportVerifyResponse>(JsonOptions);
        Assert.NotNull(result);
        Assert.True(result.Valid);
        Assert.Equal("AUTHENTIC", result.Status);
        Assert.True(result.RecordedInVaultLedger);
        Assert.Equal(passport.PayloadDigestSha256, result.ComputedDigestSha256);
    }

    [Fact]
    public async Task T16_PassportVerify_RejectsTamperedSerialNumberPayload()
    {
        var issueResp = await _client.PostAsJsonAsync(
            "/api/v1/passports/issue",
            new PassportIssueRequest("t01", "rose-gold", "obsidian", "alligator", "ORIGINAL", "CHR-2026-7701")
        );
        var passport = await issueResp.Content.ReadFromJsonAsync<AuthenticityPassport>(JsonOptions);
        Assert.NotNull(passport);

        // Tamper serial number by a single digit
        var tamperedReq = new PassportVerifyRequest(
            "CHR-2026-7702",
            passport.CalibreId,
            passport.CalibreCode,
            passport.CaseMetalId,
            passport.DialFinishId,
            passport.StrapId,
            passport.Engraving,
            passport.CoscCertified,
            passport.CoscMeanDailyRate,
            passport.ValuationVnd,
            passport.IssuedAtUtc,
            passport.HmacSha256Signature
        );

        var verifyResp = await _client.PostAsJsonAsync("/api/v1/passports/verify", tamperedReq);
        var result = await verifyResp.Content.ReadFromJsonAsync<PassportVerifyResponse>(JsonOptions);

        Assert.NotNull(result);
        Assert.False(result.Valid);
        Assert.Equal("TAMPERED_OR_INVALID", result.Status);
    }

    [Fact]
    public async Task T17_PassportVerify_RejectsTamperedValuationOrCoscStatusOrEngraving()
    {
        var issueResp = await _client.PostAsJsonAsync(
            "/api/v1/passports/issue",
            new PassportIssueRequest("rattrapante", "forged-carbon", "geneva", "alcantara", "TVT STUDIO", "CHR-2026-9901")
        );
        var passport = await issueResp.Content.ReadFromJsonAsync<AuthenticityPassport>(JsonOptions);
        Assert.NotNull(passport);

        // Tamper valuation by 1 VND
        var alteredValuation = new PassportVerifyRequest(
            passport.SerialNumber,
            passport.CalibreId,
            passport.CalibreCode,
            passport.CaseMetalId,
            passport.DialFinishId,
            passport.StrapId,
            passport.Engraving,
            passport.CoscCertified,
            passport.CoscMeanDailyRate,
            passport.ValuationVnd + 1,
            passport.IssuedAtUtc,
            passport.HmacSha256Signature
        );

        var res1 = await (await _client.PostAsJsonAsync("/api/v1/passports/verify", alteredValuation))
            .Content.ReadFromJsonAsync<PassportVerifyResponse>(JsonOptions);
        Assert.NotNull(res1);
        Assert.False(res1.Valid);

        // Tamper engraving text
        var alteredEngraving = alteredValuation with { ValuationVnd = passport.ValuationVnd, Engraving = "FORGED" };
        var res2 = await (await _client.PostAsJsonAsync("/api/v1/passports/verify", alteredEngraving))
            .Content.ReadFromJsonAsync<PassportVerifyResponse>(JsonOptions);
        Assert.NotNull(res2);
        Assert.False(res2.Valid);
    }

    [Fact]
    public async Task T18_PassportVerify_RejectsForgedOrMalformedHmacSignature()
    {
        var issueResp = await _client.PostAsJsonAsync(
            "/api/v1/passports/issue",
            new PassportIssueRequest("t01", "titanium", "obsidian", "fkm-rubber", "CHRONOS", "CHR-2026-5501")
        );
        var passport = await issueResp.Content.ReadFromJsonAsync<AuthenticityPassport>(JsonOptions);
        Assert.NotNull(passport);

        // Flip first hex character of signature
        var firstChar = passport.HmacSha256Signature[0] == 'a' ? 'b' : 'a';
        var flippedSig = firstChar + passport.HmacSha256Signature[1..];

        var verifyFlipped = await (await _client.PostAsJsonAsync(
            "/api/v1/passports/verify",
            new PassportVerifyRequest(
                passport.SerialNumber,
                passport.CalibreId,
                passport.CalibreCode,
                passport.CaseMetalId,
                passport.DialFinishId,
                passport.StrapId,
                passport.Engraving,
                passport.CoscCertified,
                passport.CoscMeanDailyRate,
                passport.ValuationVnd,
                passport.IssuedAtUtc,
                flippedSig
            )
        )).Content.ReadFromJsonAsync<PassportVerifyResponse>(JsonOptions);

        Assert.NotNull(verifyFlipped);
        Assert.False(verifyFlipped.Valid);

        // Malformed non-hex signature
        var verifyMalformed = await (await _client.PostAsJsonAsync(
            "/api/v1/passports/verify",
            new PassportVerifyRequest(
                passport.SerialNumber,
                passport.CalibreId,
                passport.CalibreCode,
                passport.CaseMetalId,
                passport.DialFinishId,
                passport.StrapId,
                passport.Engraving,
                passport.CoscCertified,
                passport.CoscMeanDailyRate,
                passport.ValuationVnd,
                passport.IssuedAtUtc,
                "not-a-valid-hex-signature"
            )
        )).Content.ReadFromJsonAsync<PassportVerifyResponse>(JsonOptions);

        Assert.NotNull(verifyMalformed);
        Assert.False(verifyMalformed.Valid);
    }

    [Fact]
    public async Task T19_PassportIssue_RejectsMalformedRequestedSerialWithBadRequest()
    {
        var resp = await _client.PostAsJsonAsync(
            "/api/v1/passports/issue",
            new PassportIssueRequest("t01", "rose-gold", "obsidian", "alligator", "GENEVE", "FAKE-123")
        );
        Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
    }

    [Fact]
    public void T20_PassportCryptoService_RejectsSignaturesSignedWithDifferentSecretKey()
    {
        var valuation = new BespokeValuationEngine();
        var cosc = new CoscTimegrapherEngine();
        var signerA = new PassportCryptoService("SECRET-KEY-ALPHA-GENEVE-2026", valuation, cosc);
        var signerB = new PassportCryptoService("SECRET-KEY-BRAVO-GENEVE-2026", valuation, cosc);

        var passport = signerA.IssuePassport(
            new PassportIssueRequest("t01", "rose-gold", "obsidian", "alligator", "KEY TEST", "CHR-2026-4401")
        );

        var verifyReq = new PassportVerifyRequest(
            passport.SerialNumber,
            passport.CalibreId,
            passport.CalibreCode,
            passport.CaseMetalId,
            passport.DialFinishId,
            passport.StrapId,
            passport.Engraving,
            passport.CoscCertified,
            passport.CoscMeanDailyRate,
            passport.ValuationVnd,
            passport.IssuedAtUtc,
            passport.HmacSha256Signature
        );

        Assert.True(signerA.VerifyPassport(verifyReq, true).Valid);
        Assert.False(signerB.VerifyPassport(verifyReq, true).Valid);
    }
}
