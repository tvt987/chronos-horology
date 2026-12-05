using Chronos.Domain.Catalog;
using Chronos.Domain.Models;

namespace Chronos.Domain.Services;

public interface ICoscTimegrapherEngine
{
    CoscAuditSummary ComputeSixPositionCoscAudit(string calibreId, double powerReserveHours, int temperatureC = 23);
    TimegrapherLabResponse EvaluateTimegrapher(TimegrapherLabRequest request);
    MovementKinematicsSnapshot EvaluateTimeWarpedKinematics(MovementKinematicsRequest request);
    double ComputeAcousticImpulseMagnitude(double beatPhaseNorm, double amplitudeDeg);
    double ComputeAcousticImpulseEnvelope(double beatPhaseNorm, double amplitudeDeg);
}

public sealed class CoscTimegrapherEngine : ICoscTimegrapherEngine
{
    public const double TourbillonPeriodSec = 60.0;
    public const double FourthWheelPeriodSec = 60.0;
    public const double ThirdWheelPeriodSec = 450.0;
    public const double CenterWheelPeriodSec = 3600.0;
    public const double HourWheelPeriodSec = 43200.0;
    public const double BarrelPeriodSec = 21600.0;
    public const int EscapeWheelTeeth = 15;

    public const double WitschiUnlockingPhase = 0.14;
    public const double WitschiPalletImpulsePhase = 0.24;
    public const double WitschiEscapeDropPhase = 0.36;
    public const double WitschiUnlockingGain = 0.58;
    public const double WitschiPalletImpulseGain = 1.0;
    public const double WitschiEscapeDropGain = 0.42;

    public const double CoscRateMin = -4.0;
    public const double CoscRateMax = 6.0;
    private const double CoscAmpMin = 240.0;
    private const double CoscAmpMax = 315.0;
    private const double CoscBeatErrorMax = 0.6;
    private const double NominalLiftAngleDeg = 52.0;
    private const double TwoPi = Math.PI * 2.0;

    private sealed record CoscPositionDef(string Id, string Label, string Orientation, double PoiseOffset);

    private static readonly CoscPositionDef[] SixPositions =
    [
        new("DU", "Dial Up (DU)", "horizontal", 0.20),
        new("DD", "Dial Down (DD)", "horizontal", -0.15),
        new("CD", "Crown Down (9H)", "vertical", 0.55),
        new("CL", "Crown Left (6H)", "vertical", -0.45),
        new("CU", "Crown Up (3H)", "vertical", 0.35),
        new("CR", "Crown Right (12H)", "vertical", -0.30),
    ];

    private static readonly IReadOnlyDictionary<string, (string Orientation, double PoiseOffset, double VerticalPenalty)> BenchPositions =
        new Dictionary<string, (string, double, double)>(StringComparer.OrdinalIgnoreCase)
        {
            ["DU"] = ("horizontal", 0.18, 0.0),
            ["CD"] = ("vertical", 0.55, 10.0),
            ["H6"] = ("vertical", -0.42, 8.0),
        };

    private static double Clamp(double value, double min, double max) =>
        Math.Min(max, Math.Max(min, value));

    private static double RoundHalfAway(double value, int decimals)
    {
        if (value == 0.0 || !double.IsFinite(value)) return 0.0;
        var factor = Math.Pow(10.0, decimals);
        var sign = value < 0.0 ? -1.0 : 1.0;
        return (sign * Math.Round(Math.Abs(value) * factor + 1e-11, 0, MidpointRounding.AwayFromZero)) / factor;
    }

    private static double ComputeTorqueRatio(double reserveRatio)
    {
        var r = Clamp(reserveRatio, 0.0, 1.0);
        if (r <= 0.001) return 0.0;
        if (r >= 0.92)
        {
            var t = (r - 0.92) / 0.08;
            return 0.985 + 0.045 * t;
        }
        if (r >= 0.18)
        {
            var t = (r - 0.18) / 0.74;
            return 0.85 + 0.135 * Math.Pow(t, 0.72);
        }
        var tail = r / 0.18;
        return 0.85 * Math.Pow(tail, 0.58);
    }

    private static double ComputeBalanceAmplitudeDeg(CalibreSpec calibre, double reserveRatio, string orientation)
    {
        var torqueRatio = ComputeTorqueRatio(reserveRatio);
        if (torqueRatio <= 0.01) return 0.0;
        var verticalPenalty = orientation == "vertical" ? (calibre.HasTourbillon ? 9.0 : 24.0) : 0.0;
        var amp = calibre.NominalAmplitudeDeg * (0.48 + 0.52 * torqueRatio) - verticalPenalty;
        return RoundHalfAway(Clamp(amp, 0.0, 325.0), 1);
    }

    private static CalibreSpec ResolveCalibreOrThrow(string? calibreId)
    {
        if (string.IsNullOrWhiteSpace(calibreId) || !HorologyCatalog.Calibres.TryGetValue(calibreId, out var calibre))
        {
            throw new ArgumentException($"Unknown calibreId '{calibreId}'. Supported: t01, rattrapante, perpetual.", nameof(calibreId));
        }
        return calibre;
    }

    public CoscAuditSummary ComputeSixPositionCoscAudit(string calibreId, double powerReserveHours, int temperatureC = 23)
    {
        var calibre = ResolveCalibreOrThrow(calibreId);
        if (temperatureC is < -10 or > 60)
        {
            throw new ArgumentOutOfRangeException(nameof(temperatureC), "Temperature must be within [-10, 60] C.");
        }

        var clampedReserve = Clamp(powerReserveHours, 0.0, calibre.PowerReserveHours);
        var reserveRatio = clampedReserve / calibre.PowerReserveHours;

        var thermalCoeff = calibre.Id.Equals("rattrapante", StringComparison.OrdinalIgnoreCase) ? 0.032 : 0.048;
        var thermalDelta = (temperatureC - 23) * thermalCoeff;
        var poiseScale = calibre.HasTourbillon ? 0.45 : 1.5;

        var horizontalAmp = ComputeBalanceAmplitudeDeg(calibre, reserveRatio, "horizontal");
        var lowTorqueShift = reserveRatio <= 0.005
            ? -18.0
            : horizontalAmp < 230.0
                ? -((230.0 - horizontalAmp) * 0.09)
                : (reserveRatio - 0.6) * 0.85;

        var positionResults = new List<CoscPositionAudit>(SixPositions.Length);
        foreach (var pos in SixPositions)
        {
            var amp = ComputeBalanceAmplitudeDeg(calibre, reserveRatio, pos.Orientation);
            var rate = RoundHalfAway(
                calibre.BaseRateSecPerDay + pos.PoiseOffset * poiseScale + thermalDelta + lowTorqueShift,
                2
            );
            var beatErr = RoundHalfAway(
                calibre.BaseBeatErrorMs + (pos.Orientation == "vertical" ? 0.04 : 0.0) + (reserveRatio < 0.15 ? 0.14 : 0.0),
                2
            );
            var pass = rate >= CoscRateMin && rate <= CoscRateMax && amp >= 220.0;
            positionResults.Add(new CoscPositionAudit(pos.Id, pos.Label, pos.Orientation, rate, amp, beatErr, pass));
        }

        var meanDailyRate = RoundHalfAway(positionResults.Average(p => p.RateSecPerDay), 2);
        var meanVariation = RoundHalfAway(positionResults.Average(p => Math.Abs(p.RateSecPerDay - meanDailyRate)), 2);
        var greatestVariation = RoundHalfAway(
            positionResults.Max(p => p.RateSecPerDay) - positionResults.Min(p => p.RateSecPerDay),
            2
        );

        var horizMean = positionResults.Where(p => p.Orientation == "horizontal").Average(p => p.RateSecPerDay);
        var vertMean = positionResults.Where(p => p.Orientation == "vertical").Average(p => p.RateSecPerDay);
        var vhDiff = RoundHalfAway(vertMean - horizMean, 2);

        var avgAmp = RoundHalfAway(positionResults.Average(p => p.AmplitudeDeg), 1);
        var maxBeatErr = RoundHalfAway(positionResults.Max(p => p.BeatErrorMs), 2);

        var certified = avgAmp >= 220.0
            && meanDailyRate >= CoscRateMin && meanDailyRate <= CoscRateMax
            && meanVariation <= 2.0
            && greatestVariation <= 5.0
            && vhDiff >= -6.0 && vhDiff <= 8.0
            && Math.Abs(thermalCoeff) <= 0.6;

        return new CoscAuditSummary(
            CalibreCode: calibre.Code,
            TemperatureC: temperatureC,
            PowerReserveHours: RoundHalfAway(clampedReserve, 1),
            PowerReservePct: RoundHalfAway(reserveRatio * 100.0, 1),
            MeanDailyRate: meanDailyRate,
            MeanVariation: meanVariation,
            GreatestVariation: greatestVariation,
            VerticalHorizontalDiff: vhDiff,
            AverageAmplitudeDeg: avgAmp,
            BeatErrorMs: maxBeatErr,
            CoscCertified: certified,
            Positions: positionResults
        );
    }

    public TimegrapherLabResponse EvaluateTimegrapher(TimegrapherLabRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var calibre = ResolveCalibreOrThrow(request.CalibreId);
        var posKey = string.IsNullOrWhiteSpace(request.Position) ? "DU" : request.Position.Trim().ToUpperInvariant();
        if (!BenchPositions.TryGetValue(posKey, out var posMeta))
        {
            throw new ArgumentException($"Unknown timegrapher position '{request.Position}'. Supported: DU, CD, H6.", nameof(request));
        }

        var regulator = RoundHalfAway(Clamp(request.RegulatorOffsetSecPerDay, -15.0, 15.0), 2);
        var beatError = RoundHalfAway(Clamp(request.BeatErrorMs, 0.0, 0.8), 2);
        var liftAngle = RoundHalfAway(Clamp(request.LiftAngleDeg, 48.0, 55.0), 1);
        var clampedReserve = Clamp(request.PowerReserveHours, 0.0, calibre.PowerReserveHours);
        var reserveRatio = clampedReserve / calibre.PowerReserveHours;

        var baseAmp = ComputeBalanceAmplitudeDeg(calibre, reserveRatio, posMeta.Orientation);
        var liftCorrection = (liftAngle - NominalLiftAngleDeg) * 3.6;
        var beatLoss = beatError * 4.5;
        var rawAmp = reserveRatio <= 0.005
            ? 0.0
            : baseAmp + liftCorrection - beatLoss - (posMeta.Orientation == "vertical" ? posMeta.VerticalPenalty * 0.25 : 0.0);
        var amplitude = RoundHalfAway(Clamp(rawAmp, 0.0, 315.0), 1);

        var thermalCoeff = calibre.Id.Equals("rattrapante", StringComparison.OrdinalIgnoreCase) ? 0.032 : 0.048;
        var thermalDelta = (request.TemperatureC - 23) * thermalCoeff;
        var poiseScale = calibre.HasTourbillon ? 0.45 : 1.4;
        var poiseDelta = posMeta.PoiseOffset * poiseScale;
        var isochronism = reserveRatio <= 0.005
            ? -18.0
            : amplitude < 240.0
                ? -((240.0 - amplitude) * 0.075)
                : (reserveRatio - 0.65) * 0.75;

        var effectiveRate = RoundHalfAway(
            calibre.BaseRateSecPerDay + regulator + poiseDelta + thermalDelta + isochronism,
            2
        );

        var beatPeriodMs = RoundHalfAway(1000.0 / (calibre.FrequencyHz * 2.0), 1);
        var slopePxPerSec = RoundHalfAway(effectiveRate * 1.45, 2);
        var lineSeparationPx = RoundHalfAway(beatError * 24.0, 2);

        var ratePass = effectiveRate >= CoscRateMin && effectiveRate <= CoscRateMax;
        var ampPass = amplitude >= CoscAmpMin && amplitude <= CoscAmpMax;
        var beatPass = beatError <= CoscBeatErrorMax;
        var coscPass = ratePass && ampPass && beatPass;

        var gradeLabel = coscPass && effectiveRate >= -2.0 && effectiveRate <= 3.0 && beatError <= 0.2 && amplitude >= 270.0
            ? "GENEVA SEAL MASTER"
            : coscPass
                ? "COSC CHRONOMETER"
                : "NEEDS REGULATION";

        var sixPosAudit = ComputeSixPositionCoscAudit(calibre.Id, clampedReserve, request.TemperatureC);

        return new TimegrapherLabResponse(
            CalibreCode: calibre.Code,
            Position: posKey,
            FrequencyVph: calibre.FrequencyVph,
            FrequencyHz: calibre.FrequencyHz,
            BeatPeriodMs: beatPeriodMs,
            RegulatorOffsetSecPerDay: regulator,
            EffectiveRateSecPerDay: effectiveRate,
            AmplitudeDeg: amplitude,
            BeatErrorMs: beatError,
            LiftAngleDeg: liftAngle,
            SlopePxPerSec: slopePxPerSec,
            LineSeparationPx: lineSeparationPx,
            CoscRatePass: ratePass,
            CoscAmplitudePass: ampPass,
            CoscBeatErrorPass: beatPass,
            CoscPass: coscPass,
            GradeLabel: gradeLabel,
            SixPositionAudit: sixPosAudit
        );
    }

    public MovementKinematicsSnapshot EvaluateTimeWarpedKinematics(MovementKinematicsRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        var calibre = ResolveCalibreOrThrow(request.CalibreId);
        if (request.TimeWarp is not (1 or 60 or 3600))
        {
            throw new ArgumentOutOfRangeException(nameof(request), "TimeWarp must be 1, 60, or 3600.");
        }

        var reserveRatio = Clamp(request.PowerReserveHours / calibre.PowerReserveHours, 0.0, 1.0);
        var isRunning = reserveRatio > 0.005;
        var safeWallSec = Math.Max(0.0, request.WallClockSec);
        var effectiveGearSimSec = isRunning ? safeWallSec * request.TimeWarp : 0.0;

        var tourbillonCageRad = -(effectiveGearSimSec / TourbillonPeriodSec) * TwoPi;
        var fourthWheelRad = -(effectiveGearSimSec / FourthWheelPeriodSec) * TwoPi;
        var thirdWheelRad = +(effectiveGearSimSec / ThirdWheelPeriodSec) * TwoPi;
        var centerWheelRad = -(effectiveGearSimSec / CenterWheelPeriodSec) * TwoPi;
        var hourWheelUnwrappedRad = -(effectiveGearSimSec / HourWheelPeriodSec) * TwoPi;
        var hourHandRad = -((effectiveGearSimSec % HourWheelPeriodSec) / HourWheelPeriodSec) * TwoPi;
        var minuteHandRad = -((effectiveGearSimSec % CenterWheelPeriodSec) / CenterWheelPeriodSec) * TwoPi;
        var mainspringBarrelRad = +(effectiveGearSimSec / BarrelPeriodSec) * TwoPi + request.WindingBoostRad;

        var oscTimeSec = isRunning ? safeWallSec : 0.0;
        var ampDeg = ComputeBalanceAmplitudeDeg(calibre, reserveRatio, "horizontal");
        var visualSwingRad = isRunning ? (ampDeg / 300.0) * Math.PI * 0.58 : 0.0;
        var balancePhase = TwoPi * calibre.FrequencyHz * oscTimeSec;
        var balanceWheelRad = visualSwingRad * Math.Sin(balancePhase);
        var hairspringScale = 1.0 + 0.055 * Math.Sin(balancePhase);
        var escapeWheelRad = -(oscTimeSec * (calibre.FrequencyHz / EscapeWheelTeeth)) * TwoPi;

        return new MovementKinematicsSnapshot(
            CalibreId: calibre.Id,
            WallClockSec: safeWallSec,
            TimeWarp: request.TimeWarp,
            EffectiveGearSimSec: effectiveGearSimSec,
            ClampedBalanceFrequencyHz: isRunning ? calibre.FrequencyHz : 0.0,
            ClampedBalanceFrequencyVph: isRunning ? calibre.FrequencyVph : 0,
            TourbillonCageRad: Math.Round(tourbillonCageRad, 6, MidpointRounding.AwayFromZero),
            FourthWheelRad: Math.Round(fourthWheelRad, 6, MidpointRounding.AwayFromZero),
            ThirdWheelRad: Math.Round(thirdWheelRad, 6, MidpointRounding.AwayFromZero),
            CenterWheelRad: Math.Round(centerWheelRad, 6, MidpointRounding.AwayFromZero),
            HourWheelUnwrappedRad: Math.Round(hourWheelUnwrappedRad, 6, MidpointRounding.AwayFromZero),
            HourHandRad: Math.Round(hourHandRad, 6, MidpointRounding.AwayFromZero),
            MinuteHandRad: Math.Round(minuteHandRad, 6, MidpointRounding.AwayFromZero),
            MainspringBarrelRad: mainspringBarrelRad == 0.0 ? 0.0 : Math.Round(mainspringBarrelRad, 6, MidpointRounding.AwayFromZero),
            BalanceWheelRad: Math.Round(balanceWheelRad, 6, MidpointRounding.AwayFromZero),
            HairspringScale: Math.Round(hairspringScale, 6, MidpointRounding.AwayFromZero),
            EscapeWheelRad: Math.Round(escapeWheelRad, 6, MidpointRounding.AwayFromZero)
        );
    }

    public double ComputeAcousticImpulseMagnitude(double beatPhaseNorm, double amplitudeDeg)
    {
        if (amplitudeDeg <= 1.0) return 0.0;
        var p = ((beatPhaseNorm % 1.0) + 1.0) % 1.0;
        var ampScale = Clamp(amplitudeDeg / 300.0, 0.2, 1.1);

        static double Gaussian(double phase, double center, double width, double height)
        {
            var d = (phase - center) / width;
            return height * Math.Exp(-0.5 * d * d);
        }

        var unlock = Gaussian(p, WitschiUnlockingPhase, 0.016, WitschiUnlockingGain);
        var impulse = Gaussian(p, WitschiPalletImpulsePhase, 0.022, WitschiPalletImpulseGain);
        var drop = Gaussian(p, WitschiEscapeDropPhase, 0.018, WitschiEscapeDropGain);

        return Math.Round((unlock + impulse + drop) * ampScale, 4, MidpointRounding.AwayFromZero);
    }

    public double ComputeAcousticImpulseEnvelope(double beatPhaseNorm, double amplitudeDeg)
    {
        if (amplitudeDeg <= 1.0) return 0.0;
        var p = ((beatPhaseNorm % 1.0) + 1.0) % 1.0;
        var ampScale = Clamp(amplitudeDeg / 300.0, 0.2, 1.1);

        static double Gaussian(double phase, double center, double width, double height)
        {
            var d = (phase - center) / width;
            return height * Math.Exp(-0.5 * d * d);
        }

        var unlock = Gaussian(p, WitschiUnlockingPhase, 0.016, WitschiUnlockingGain);
        var impulse = Gaussian(p, WitschiPalletImpulsePhase, 0.022, WitschiPalletImpulseGain);
        var drop = Gaussian(p, WitschiEscapeDropPhase, 0.018, WitschiEscapeDropGain);
        var carrier = Math.Sin(p * Math.PI * 52.0);

        return Math.Round((unlock + impulse + drop) * ampScale * carrier, 4, MidpointRounding.AwayFromZero);
    }
}
