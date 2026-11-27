using Chronos.Domain.Catalog;
using Chronos.Domain.Models;

namespace Chronos.Domain.Services;

public interface ICoscTimegrapherEngine
{
    CoscAuditSummary ComputeSixPositionCoscAudit(string calibreId, double powerReserveHours, int temperatureC = 23);
    TimegrapherLabResponse EvaluateTimegrapher(TimegrapherLabRequest request);
}

public sealed class CoscTimegrapherEngine : ICoscTimegrapherEngine
{
    private const double CoscRateMin = -4.0;
    private const double CoscRateMax = 6.0;
    private const double CoscAmpMin = 240.0;
    private const double CoscAmpMax = 315.0;
    private const double CoscBeatErrorMax = 0.6;
    private const double NominalLiftAngleDeg = 52.0;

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
        return Math.Round(Clamp(amp, 0.0, 325.0), 1);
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
            var rate = Math.Round(
                calibre.BaseRateSecPerDay + pos.PoiseOffset * poiseScale + thermalDelta + lowTorqueShift,
                2
            );
            var beatErr = Math.Round(
                calibre.BaseBeatErrorMs + (pos.Orientation == "vertical" ? 0.04 : 0.0) + (reserveRatio < 0.15 ? 0.14 : 0.0),
                2
            );
            var pass = rate >= CoscRateMin && rate <= CoscRateMax && amp >= 220.0;
            positionResults.Add(new CoscPositionAudit(pos.Id, pos.Label, pos.Orientation, rate, amp, beatErr, pass));
        }

        var meanDailyRate = Math.Round(positionResults.Average(p => p.RateSecPerDay), 2);
        var meanVariation = Math.Round(positionResults.Average(p => Math.Abs(p.RateSecPerDay - meanDailyRate)), 2);
        var greatestVariation = Math.Round(
            positionResults.Max(p => p.RateSecPerDay) - positionResults.Min(p => p.RateSecPerDay),
            2
        );

        var horizMean = positionResults.Where(p => p.Orientation == "horizontal").Average(p => p.RateSecPerDay);
        var vertMean = positionResults.Where(p => p.Orientation == "vertical").Average(p => p.RateSecPerDay);
        var vhDiff = Math.Round(vertMean - horizMean, 2);

        var avgAmp = Math.Round(positionResults.Average(p => p.AmplitudeDeg), 1);
        var maxBeatErr = Math.Round(positionResults.Max(p => p.BeatErrorMs), 2);

        var certified = avgAmp >= 220.0
            && meanDailyRate >= CoscRateMin && meanDailyRate <= CoscRateMax
            && meanVariation <= 2.0
            && greatestVariation <= 5.0
            && vhDiff >= -6.0 && vhDiff <= 8.0
            && Math.Abs(thermalCoeff) <= 0.6;

        return new CoscAuditSummary(
            CalibreCode: calibre.Code,
            TemperatureC: temperatureC,
            PowerReserveHours: Math.Round(clampedReserve, 1),
            PowerReservePct: Math.Round(reserveRatio * 100.0, 1),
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

        var regulator = Math.Round(Clamp(request.RegulatorOffsetSecPerDay, -15.0, 15.0), 2);
        var beatError = Math.Round(Clamp(request.BeatErrorMs, 0.0, 0.8), 2);
        var liftAngle = Math.Round(Clamp(request.LiftAngleDeg, 48.0, 55.0), 1);
        var clampedReserve = Clamp(request.PowerReserveHours, 0.0, calibre.PowerReserveHours);
        var reserveRatio = clampedReserve / calibre.PowerReserveHours;

        var baseAmp = ComputeBalanceAmplitudeDeg(calibre, reserveRatio, posMeta.Orientation);
        var liftCorrection = (liftAngle - NominalLiftAngleDeg) * 3.6;
        var beatLoss = beatError * 4.5;
        var rawAmp = reserveRatio <= 0.005
            ? 0.0
            : baseAmp + liftCorrection - beatLoss - (posMeta.Orientation == "vertical" ? posMeta.VerticalPenalty * 0.25 : 0.0);
        var amplitude = Math.Round(Clamp(rawAmp, 0.0, 315.0), 1);

        var thermalCoeff = calibre.Id.Equals("rattrapante", StringComparison.OrdinalIgnoreCase) ? 0.032 : 0.048;
        var thermalDelta = (request.TemperatureC - 23) * thermalCoeff;
        var poiseScale = calibre.HasTourbillon ? 0.45 : 1.4;
        var poiseDelta = posMeta.PoiseOffset * poiseScale;
        var isochronism = reserveRatio <= 0.005
            ? -18.0
            : amplitude < 240.0
                ? -((240.0 - amplitude) * 0.075)
                : (reserveRatio - 0.65) * 0.75;

        var effectiveRate = Math.Round(
            calibre.BaseRateSecPerDay + regulator + poiseDelta + thermalDelta + isochronism,
            2
        );

        var beatPeriodMs = Math.Round(1000.0 / (calibre.FrequencyHz * 2.0), 1);
        var slopePxPerSec = Math.Round(effectiveRate * 1.45, 2);
        var lineSeparationPx = Math.Round(beatError * 24.0, 2);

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
}
