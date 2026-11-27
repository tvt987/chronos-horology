namespace Chronos.Domain.Models;

public sealed record CalibreSpec(
    string Id,
    string Code,
    string Name,
    long BasePriceVnd,
    int FrequencyVph,
    double FrequencyHz,
    double PowerReserveHours,
    int Jewels,
    int Components,
    bool HasTourbillon,
    double NominalTorqueNmm,
    double NominalAmplitudeDeg,
    double BaseRateSecPerDay,
    double BaseBeatErrorMs
);

public sealed record CaseMetalOption(
    string Id,
    string Name,
    string AlloySpec,
    long PriceDeltaVnd
);

public sealed record DialFinishOption(
    string Id,
    string Name,
    long PriceDeltaVnd
);

public sealed record StrapOption(
    string Id,
    string Name,
    long PriceDeltaVnd
);

public sealed record CommissionQuoteRequest(
    string CalibreId,
    string CaseMetalId,
    string DialFinishId,
    string StrapId,
    string? Engraving
);

public sealed record CommissionQuoteResponse(
    string CalibreCode,
    string CalibreName,
    string CaseMetal,
    string DialFinish,
    string Strap,
    string SanitizedEngraving,
    long BaseVnd,
    long CaseDeltaVnd,
    long DialDeltaVnd,
    long StrapDeltaVnd,
    long EngravingFeeVnd,
    long TotalVnd,
    long TotalUsd,
    long CollectorDepositVnd,
    long EnterpriseLicenseVnd,
    DateTimeOffset QuotedAtUtc
);

public sealed record CoscPositionAudit(
    string PositionId,
    string Label,
    string Orientation,
    double RateSecPerDay,
    double AmplitudeDeg,
    double BeatErrorMs,
    bool WithinTolerance
);

public sealed record CoscAuditSummary(
    string CalibreCode,
    int TemperatureC,
    double PowerReserveHours,
    double PowerReservePct,
    double MeanDailyRate,
    double MeanVariation,
    double GreatestVariation,
    double VerticalHorizontalDiff,
    double AverageAmplitudeDeg,
    double BeatErrorMs,
    bool CoscCertified,
    IReadOnlyList<CoscPositionAudit> Positions
);

public sealed record TimegrapherLabRequest(
    string CalibreId,
    double RegulatorOffsetSecPerDay = 0.0,
    double BeatErrorMs = 0.1,
    double LiftAngleDeg = 52.0,
    string Position = "DU",
    double PowerReserveHours = 64.0,
    int TemperatureC = 23
);

public sealed record TimegrapherLabResponse(
    string CalibreCode,
    string Position,
    int FrequencyVph,
    double FrequencyHz,
    double BeatPeriodMs,
    double RegulatorOffsetSecPerDay,
    double EffectiveRateSecPerDay,
    double AmplitudeDeg,
    double BeatErrorMs,
    double LiftAngleDeg,
    double SlopePxPerSec,
    double LineSeparationPx,
    bool CoscRatePass,
    bool CoscAmplitudePass,
    bool CoscBeatErrorPass,
    bool CoscPass,
    string GradeLabel,
    CoscAuditSummary SixPositionAudit
);

public sealed record PassportIssueRequest(
    string CalibreId,
    string CaseMetalId,
    string DialFinishId,
    string StrapId,
    string? Engraving,
    string? RequestedSerialNumber,
    double PowerReserveHours = 64.0,
    int TemperatureC = 23
);

public sealed record AuthenticityPassport(
    string PassportVersion,
    string SerialNumber,
    string CalibreId,
    string CalibreCode,
    string CaseMetalId,
    string DialFinishId,
    string StrapId,
    string Engraving,
    bool CoscCertified,
    double CoscMeanDailyRate,
    long ValuationVnd,
    DateTimeOffset IssuedAtUtc,
    string PayloadDigestSha256,
    string HmacSha256Signature
);

public sealed record PassportVerifyRequest(
    string SerialNumber,
    string CalibreId,
    string CalibreCode,
    string CaseMetalId,
    string DialFinishId,
    string StrapId,
    string Engraving,
    bool CoscCertified,
    double CoscMeanDailyRate,
    long ValuationVnd,
    DateTimeOffset IssuedAtUtc,
    string HmacSha256Signature
);

public sealed record PassportVerifyResponse(
    bool Valid,
    string Status,
    string Reason,
    string SerialNumber,
    string ComputedDigestSha256,
    bool RecordedInVaultLedger,
    DateTimeOffset VerifiedAtUtc
);
