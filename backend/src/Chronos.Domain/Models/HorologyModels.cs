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

public sealed record IsochronismLabRequest(
    string CalibreId,
    string BarrelArchitecture = "twin-barrel-remontoir",
    int TemperatureC = 23,
    int MagneticFieldGauss = 0,
    string HairspringAlloy = "silicon-si14",
    int InspectionHour = 36
);

public sealed record IsochronismSamplePoint(
    int Hour,
    double RemainingPct,
    double TorqueNmm,
    double TorqueRatio,
    double AmplitudeDeg,
    double RateSecPerDay,
    bool WithinCoscCorridor
);

public sealed record IsochronismArchitectureSummary(
    string Architecture,
    double PeakTorqueNmm,
    double EndTorqueNmm,
    double TorqueDropPct,
    double PeakAmplitudeDeg,
    double MinAmplitudeDeg,
    double MeanRateSecPerDay,
    double MaxRateSecPerDay,
    double MinRateSecPerDay,
    double RateSpreadSecPerDay,
    double HoursWithinCosc,
    bool CoscMasterCertified,
    string StatusBadge
);

public sealed record IsochronismChecks(
    bool MeanRatePass,
    bool CorridorPass,
    bool AmplitudePass,
    bool SpreadPass,
    bool MagneticPass
);

public sealed record IsochronismLabResponse(
    string CalibreId,
    string CalibreCode,
    string ActiveArchitecture,
    int TemperatureC,
    int MagneticFieldGauss,
    string HairspringAlloy,
    double ThermalDriftSecPerDay,
    double MagneticRatePerturbationSecPerDay,
    double MagneticAmplitudeLossDeg,
    int InspectionHour,
    IReadOnlyList<IsochronismSamplePoint> SingleBarrelSeries,
    IReadOnlyList<IsochronismSamplePoint> TwinBarrelSeries,
    IsochronismArchitectureSummary SingleBarrelSummary,
    IsochronismArchitectureSummary TwinBarrelSummary,
    IsochronismArchitectureSummary ActiveSummary,
    double IsochronismStabilityGainPct,
    IsochronismChecks Checks
);

public sealed record ProvenanceValuationRequest(
    string CalibreId,
    string CaseMetalId,
    int EditionSize = 25,
    string AuctionHouse = "phillips-geneva",
    bool HasBoxAndPapers = true,
    bool HasHmacServiceHistory = true,
    int HorizonYears = 15,
    PassportVerifyRequest? Passport = null
);

public sealed record AuctionValuationPoint(
    int Year,
    long P10ConservativeUsd,
    long P50MedianUsd,
    long P90TrophyUsd
);

public sealed record ProvenanceValuationResponse(
    string CalibreId,
    string CalibreCode,
    string CaseMetalId,
    int EditionSize,
    string AuctionHouse,
    string AuctionHouseLabel,
    bool HasBoxAndPapers,
    bool HmacServiceHistoryApplied,
    bool HmacPassportVerified,
    string PassportVerificationStatus,
    bool RecordedInVaultLedger,
    int HorizonYears,
    long RetailPriceUsd,
    double ProvenanceMultiplier,
    int HmacPremiumPct,
    int BoxAndPapersImpactPct,
    double AnnualMedianCagrPct,
    IReadOnlyList<AuctionValuationPoint> Series,
    AuctionValuationPoint HorizonValuation,
    double TotalMedianGainPct,
    string LiquidityGrade,
    DateTimeOffset EvaluatedAtUtc
);

public sealed record MovementKinematicsRequest(
    string CalibreId,
    double WallClockSec,
    int TimeWarp = 1,
    double PowerReserveHours = 64.0,
    double ChronoElapsedMs = 0.0,
    double WindingBoostRad = 0.0
);

public sealed record MovementKinematicsSnapshot(
    string CalibreId,
    double WallClockSec,
    int TimeWarp,
    double EffectiveGearSimSec,
    double ClampedBalanceFrequencyHz,
    int ClampedBalanceFrequencyVph,
    double TourbillonCageRad,
    double FourthWheelRad,
    double ThirdWheelRad,
    double CenterWheelRad,
    double HourWheelUnwrappedRad,
    double HourHandRad,
    double MinuteHandRad,
    double MainspringBarrelRad,
    double BalanceWheelRad,
    double HairspringScale,
    double EscapeWheelRad
);
