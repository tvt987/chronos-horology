using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Chronos.Domain.Models;

namespace Chronos.Domain.Services;

public interface IPassportCryptoService
{
    string GenerateSerialNumber();
    string BuildCanonicalPayload(
        string serialNumber,
        string calibreId,
        string calibreCode,
        string caseMetalId,
        string dialFinishId,
        string strapId,
        string engraving,
        bool coscCertified,
        double coscMeanDailyRate,
        long valuationVnd,
        DateTimeOffset issuedAtUtc
    );
    string ComputeSha256Hex(string canonicalPayload);
    string SignCanonicalPayload(string canonicalPayload);
    bool VerifySignatureConstantTime(string canonicalPayload, string providedSignatureHex);
    AuthenticityPassport IssuePassport(PassportIssueRequest request);
    PassportVerifyResponse VerifyPassport(PassportVerifyRequest request, bool recordedInLedger);
}

public sealed partial class PassportCryptoService : IPassportCryptoService
{
    public const string CurrentPassportVersion = "CHRONOS-PASSPORT-V2";

    [GeneratedRegex("^CHR-2026-[A-Z0-9]{4,8}$", RegexOptions.Compiled)]
    private static partial Regex SerialRegex();

    private readonly byte[] _hmacSecretKey;
    private readonly IBespokeValuationEngine _valuation;
    private readonly ICoscTimegrapherEngine _cosc;

    public PassportCryptoService(
        string hmacSecret,
        IBespokeValuationEngine valuation,
        ICoscTimegrapherEngine cosc)
    {
        if (string.IsNullOrWhiteSpace(hmacSecret) || hmacSecret.Length < 16)
        {
            throw new ArgumentException("HMAC secret must be at least 16 characters long.", nameof(hmacSecret));
        }

        _hmacSecretKey = Encoding.UTF8.GetBytes(hmacSecret);
        _valuation = valuation;
        _cosc = cosc;
    }

    public string GenerateSerialNumber()
    {
        var num = RandomNumberGenerator.GetInt32(1000, 9999);
        var suffix = Convert.ToHexString(RandomNumberGenerator.GetBytes(2));
        return $"CHR-2026-{num}{suffix}";
    }

    public string BuildCanonicalPayload(
        string serialNumber,
        string calibreId,
        string calibreCode,
        string caseMetalId,
        string dialFinishId,
        string strapId,
        string engraving,
        bool coscCertified,
        double coscMeanDailyRate,
        long valuationVnd,
        DateTimeOffset issuedAtUtc)
    {
        return string.Join(
            '|',
            CurrentPassportVersion,
            serialNumber.Trim().ToUpperInvariant(),
            calibreId.Trim().ToLowerInvariant(),
            calibreCode.Trim().ToUpperInvariant(),
            caseMetalId.Trim().ToLowerInvariant(),
            dialFinishId.Trim().ToLowerInvariant(),
            strapId.Trim().ToLowerInvariant(),
            engraving.Trim().ToUpperInvariant(),
            coscCertified ? "PASS" : "FAIL",
            coscMeanDailyRate.ToString("F2", CultureInfo.InvariantCulture),
            valuationVnd.ToString(CultureInfo.InvariantCulture),
            issuedAtUtc.UtcDateTime.ToString("O", CultureInfo.InvariantCulture)
        );
    }

    public string ComputeSha256Hex(string canonicalPayload)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(canonicalPayload));
        return Convert.ToHexString(hash).ToLowerInvariant();
    }

    public string SignCanonicalPayload(string canonicalPayload)
    {
        var mac = HMACSHA256.HashData(_hmacSecretKey, Encoding.UTF8.GetBytes(canonicalPayload));
        return Convert.ToHexString(mac).ToLowerInvariant();
    }

    public bool VerifySignatureConstantTime(string canonicalPayload, string providedSignatureHex)
    {
        if (string.IsNullOrWhiteSpace(providedSignatureHex))
        {
            return false;
        }

        var trimmed = providedSignatureHex.Trim();
        if (trimmed.Length != 64)
        {
            return false;
        }

        byte[] providedBytes;
        try
        {
            providedBytes = Convert.FromHexString(trimmed);
        }
        catch (FormatException)
        {
            return false;
        }

        var expectedBytes = HMACSHA256.HashData(_hmacSecretKey, Encoding.UTF8.GetBytes(canonicalPayload));
        return CryptographicOperations.FixedTimeEquals(expectedBytes, providedBytes);
    }

    public AuthenticityPassport IssuePassport(PassportIssueRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var quote = _valuation.ComputeQuote(new CommissionQuoteRequest(
            request.CalibreId,
            request.CaseMetalId,
            request.DialFinishId,
            request.StrapId,
            request.Engraving
        ));

        var coscAudit = _cosc.ComputeSixPositionCoscAudit(
            request.CalibreId,
            request.PowerReserveHours,
            request.TemperatureC
        );

        string serial;
        if (!string.IsNullOrWhiteSpace(request.RequestedSerialNumber))
        {
            var candidate = request.RequestedSerialNumber.Trim().ToUpperInvariant();
            if (!SerialRegex().IsMatch(candidate))
            {
                throw new ArgumentException(
                    "RequestedSerialNumber must match pattern CHR-2026-[A-Z0-9]{4,8}.",
                    nameof(request)
                );
            }
            serial = candidate;
        }
        else
        {
            serial = GenerateSerialNumber();
        }

        var issuedAtUtc = DateTimeOffset.UtcNow;
        var canonical = BuildCanonicalPayload(
            serial,
            request.CalibreId,
            quote.CalibreCode,
            request.CaseMetalId,
            request.DialFinishId,
            request.StrapId,
            quote.SanitizedEngraving,
            coscAudit.CoscCertified,
            coscAudit.MeanDailyRate,
            quote.TotalVnd,
            issuedAtUtc
        );

        var digest = ComputeSha256Hex(canonical);
        var signature = SignCanonicalPayload(canonical);

        return new AuthenticityPassport(
            PassportVersion: CurrentPassportVersion,
            SerialNumber: serial,
            CalibreId: request.CalibreId.Trim().ToLowerInvariant(),
            CalibreCode: quote.CalibreCode,
            CaseMetalId: request.CaseMetalId.Trim().ToLowerInvariant(),
            DialFinishId: request.DialFinishId.Trim().ToLowerInvariant(),
            StrapId: request.StrapId.Trim().ToLowerInvariant(),
            Engraving: quote.SanitizedEngraving,
            CoscCertified: coscAudit.CoscCertified,
            CoscMeanDailyRate: coscAudit.MeanDailyRate,
            ValuationVnd: quote.TotalVnd,
            IssuedAtUtc: issuedAtUtc,
            PayloadDigestSha256: digest,
            HmacSha256Signature: signature
        );
    }

    public PassportVerifyResponse VerifyPassport(PassportVerifyRequest request, bool recordedInLedger)
    {
        ArgumentNullException.ThrowIfNull(request);

        var canonical = BuildCanonicalPayload(
            request.SerialNumber ?? string.Empty,
            request.CalibreId ?? string.Empty,
            request.CalibreCode ?? string.Empty,
            request.CaseMetalId ?? string.Empty,
            request.DialFinishId ?? string.Empty,
            request.StrapId ?? string.Empty,
            request.Engraving ?? string.Empty,
            request.CoscCertified,
            request.CoscMeanDailyRate,
            request.ValuationVnd,
            request.IssuedAtUtc
        );

        var computedDigest = ComputeSha256Hex(canonical);
        var valid = VerifySignatureConstantTime(canonical, request.HmacSha256Signature ?? string.Empty);

        return new PassportVerifyResponse(
            Valid: valid,
            Status: valid ? "AUTHENTIC" : "TAMPERED_OR_INVALID",
            Reason: valid
                ? "HMAC-SHA256 cryptographic signature verified via constant-time comparison."
                : "Cryptographic signature mismatch: serial certificate payload or signature has been altered.",
            SerialNumber: (request.SerialNumber ?? string.Empty).Trim().ToUpperInvariant(),
            ComputedDigestSha256: computedDigest,
            RecordedInVaultLedger: recordedInLedger,
            VerifiedAtUtc: DateTimeOffset.UtcNow
        );
    }
}
