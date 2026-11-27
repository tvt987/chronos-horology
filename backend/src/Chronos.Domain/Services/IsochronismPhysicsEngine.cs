using Chronos.Domain.Catalog;
using Chronos.Domain.Models;

namespace Chronos.Domain.Services;

public interface IIsochronismPhysicsEngine
{
    IsochronismLabResponse Evaluate(IsochronismLabRequest request);
}

public sealed class IsochronismPhysicsEngine : IIsochronismPhysicsEngine
{
    public const int ReserveHours = 72;
    public const int StepHours = 3;
    private const double CoscRateMinSd = -4.0;
    private const double CoscRateMaxSd = 6.0;
    private const double CoscAmplitudeMinDeg = 225.0;
    private const double CoscSpreadMaxSd = 5.0;
    private const double MetasMagneticDriftMaxSd = 2.0;

    private static readonly HashSet<int> SupportedGaussLevels = [0, 1000, 15000];
    private static readonly HashSet<int> SupportedTemperatures = [8, 23, 38];

    private static double Clamp(double val, double min, double max) =>
        Math.Min(max, Math.Max(min, val));

    private static double RoundTo(double val, int decimals) =>
        Math.Round(val, decimals, MidpointRounding.AwayFromZero);

    private static double ComputeTorqueRatio(string architecture, double remainingRatio)
    {
        var rem = Clamp(remainingRatio, 0.0, 1.0);

        if (architecture == "twin-barrel-remontoir")
        {
            if (rem >= 0.12)
            {
                var t = (rem - 0.12) / 0.88;
                return 0.945 + 0.04 * Math.Pow(t, 0.55);
            }
            var tailTwin = rem / 0.12;
            return 0.835 + 0.11 * Math.Pow(tailTwin, 0.8);
        }

        if (rem >= 0.88)
        {
            var surge = (rem - 0.88) / 0.12;
            return 0.96 + 0.08 * surge;
        }
        if (rem >= 0.22)
        {
            var mid = (rem - 0.22) / 0.66;
            return 0.68 + 0.28 * Math.Pow(mid, 0.85);
        }
        var tailSingle = rem / 0.22;
        return 0.36 + 0.32 * Math.Pow(tailSingle, 0.75);
    }

    private static (double RateDrift, double AmpLoss) ComputeMagneticPerturbation(string alloy, int gauss)
    {
        if (gauss == 0) return (0.0, 0.0);

        if (alloy == "silicon-si14")
        {
            return gauss == 1000 ? (0.08, 0.4) : (0.45, 2.2);
        }

        return gauss == 1000 ? (7.8, 18.0) : (28.5, 78.0);
    }

    private static (double RateDrift, double AmpAdjustment) ComputeThermalShock(string alloy, int temperatureC)
    {
        var coeff = alloy == "silicon-si14" ? 0.022 : 0.095;
        var rateDrift = RoundTo((temperatureC - 23) * coeff, 2);
        var ampAdj = temperatureC == 8 ? -5.5 : temperatureC == 38 ? 2.0 : 0.0;
        return (rateDrift, ampAdj);
    }

    private static (double BaseMaxAmp, double BaseRate) ResolveCalibreParams(CalibreSpec spec) =>
        spec.Id.ToLowerInvariant() switch
        {
            "rattrapante" => (308.0, 0.65),
            "perpetual" => (315.0, 0.75),
            _ => (312.0, 0.80),
        };

    private static (List<IsochronismSamplePoint> Series, IsochronismArchitectureSummary Summary, IsochronismChecks Checks) EvaluateArchitecture(
        CalibreSpec calibre,
        string architecture,
        int temperatureC,
        int magneticFieldGauss,
        string alloy)
    {
        var (baseMaxAmp, baseRate) = ResolveCalibreParams(calibre);
        var (thermalRate, thermalAmpAdj) = ComputeThermalShock(alloy, temperatureC);
        var (magRate, magAmpLoss) = ComputeMagneticPerturbation(alloy, magneticFieldGauss);

        var stepCount = ReserveHours / StepHours;
        var series = new List<IsochronismSamplePoint>(stepCount + 1);

        for (var i = 0; i <= stepCount; i++)
        {
            var hour = i * StepHours;
            var remainingRatio = Clamp(1.0 - (hour / (double)ReserveHours), 0.0, 1.0);
            var torqueRatio = ComputeTorqueRatio(architecture, remainingRatio);
            var torqueNmm = RoundTo(calibre.NominalTorqueNmm * torqueRatio, 2);

            var rawAmp = architecture == "twin-barrel-remontoir"
                ? baseMaxAmp * (0.46 + 0.54 * torqueRatio) + thermalAmpAdj - magAmpLoss
                : baseMaxAmp * (0.52 + 0.48 * torqueRatio) + thermalAmpAdj - magAmpLoss;
            var amplitudeDeg = RoundTo(Clamp(rawAmp, 120.0, 315.0), 1);

            double isochronismDrift;
            if (architecture == "twin-barrel-remontoir")
            {
                isochronismDrift = (torqueRatio - 0.96) * 4.5;
            }
            else
            {
                var overbank = torqueRatio > 1.0 ? (torqueRatio - 1.0) * 32.0 : 0.0;
                var midSlope = (torqueRatio - 0.88) * 7.5;
                var lowAmpDrag = amplitudeDeg < 250.0 ? -((250.0 - amplitudeDeg) * 0.14) : 0.0;
                isochronismDrift = overbank + midSlope + lowAmpDrag;
            }

            var rateSecPerDay = RoundTo(baseRate + isochronismDrift + thermalRate + magRate, 2);
            var withinCorridor = rateSecPerDay >= CoscRateMinSd && rateSecPerDay <= CoscRateMaxSd;

            series.Add(new IsochronismSamplePoint(
                Hour: hour,
                RemainingPct: RoundTo(remainingRatio * 100.0, 1),
                TorqueNmm: torqueNmm,
                TorqueRatio: RoundTo(torqueRatio, 3),
                AmplitudeDeg: amplitudeDeg,
                RateSecPerDay: rateSecPerDay,
                WithinCoscCorridor: withinCorridor
            ));
        }

        var peakTorque = series[0].TorqueNmm;
        var endTorque = series[^1].TorqueNmm;
        var torqueDropPct = RoundTo(((peakTorque - endTorque) / peakTorque) * 100.0, 1);

        var peakAmp = RoundTo(series.Max(p => p.AmplitudeDeg), 1);
        var minAmp = RoundTo(series.Min(p => p.AmplitudeDeg), 1);
        var meanRate = RoundTo(series.Average(p => p.RateSecPerDay), 2);
        var maxRate = RoundTo(series.Max(p => p.RateSecPerDay), 2);
        var minRate = RoundTo(series.Min(p => p.RateSecPerDay), 2);
        var spread = RoundTo(maxRate - minRate, 2);
        var corridorSamples = series.Count(p => p.WithinCoscCorridor);
        var hoursWithinCosc = RoundTo((corridorSamples / (double)series.Count) * ReserveHours, 1);

        var checks = new IsochronismChecks(
            MeanRatePass: meanRate >= CoscRateMinSd && meanRate <= CoscRateMaxSd,
            CorridorPass: corridorSamples == series.Count,
            AmplitudePass: minAmp >= CoscAmplitudeMinDeg,
            SpreadPass: spread <= CoscSpreadMaxSd,
            MagneticPass: Math.Abs(magRate) <= MetasMagneticDriftMaxSd
        );

        var certified = checks.MeanRatePass
            && checks.CorridorPass
            && checks.AmplitudePass
            && checks.SpreadPass
            && checks.MagneticPass;

        var summary = new IsochronismArchitectureSummary(
            Architecture: architecture,
            PeakTorqueNmm: peakTorque,
            EndTorqueNmm: endTorque,
            TorqueDropPct: torqueDropPct,
            PeakAmplitudeDeg: peakAmp,
            MinAmplitudeDeg: minAmp,
            MeanRateSecPerDay: meanRate,
            MaxRateSecPerDay: maxRate,
            MinRateSecPerDay: minRate,
            RateSpreadSecPerDay: spread,
            HoursWithinCosc: hoursWithinCosc,
            CoscMasterCertified: certified,
            StatusBadge: certified ? "COSC MASTER CERTIFIED" : "OUT OF SPEC"
        );

        return (series, summary, checks);
    }

    public IsochronismLabResponse Evaluate(IsochronismLabRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (string.IsNullOrWhiteSpace(request.CalibreId) || !HorologyCatalog.Calibres.TryGetValue(request.CalibreId, out var calibre))
        {
            throw new ArgumentException($"Unknown calibreId '{request.CalibreId}'. Supported: t01, rattrapante, perpetual.", nameof(request));
        }

        var arch = (request.BarrelArchitecture ?? string.Empty).Trim().ToLowerInvariant();
        if (arch is not ("single-barrel" or "twin-barrel-remontoir"))
        {
            throw new ArgumentException($"Unknown barrelArchitecture '{request.BarrelArchitecture}'. Supported: single-barrel, twin-barrel-remontoir.", nameof(request));
        }

        var alloy = (request.HairspringAlloy ?? string.Empty).Trim().ToLowerInvariant();
        if (alloy is not ("silicon-si14" or "nivarox-1"))
        {
            throw new ArgumentException($"Unknown hairspringAlloy '{request.HairspringAlloy}'. Supported: silicon-si14, nivarox-1.", nameof(request));
        }

        if (!SupportedTemperatures.Contains(request.TemperatureC))
        {
            throw new ArgumentException($"Unsupported COSC thermal chamber temperature '{request.TemperatureC}'. Supported: 8, 23, 38.", nameof(request));
        }

        if (!SupportedGaussLevels.Contains(request.MagneticFieldGauss))
        {
            throw new ArgumentException($"Unsupported magneticFieldGauss '{request.MagneticFieldGauss}'. Supported: 0, 1000, 15000.", nameof(request));
        }

        var (thermalRate, _) = ComputeThermalShock(alloy, request.TemperatureC);
        var (magRate, magAmpLoss) = ComputeMagneticPerturbation(alloy, request.MagneticFieldGauss);

        var singleResult = EvaluateArchitecture(calibre, "single-barrel", request.TemperatureC, request.MagneticFieldGauss, alloy);
        var twinResult = EvaluateArchitecture(calibre, "twin-barrel-remontoir", request.TemperatureC, request.MagneticFieldGauss, alloy);

        var activeResult = arch == "twin-barrel-remontoir" ? twinResult : singleResult;
        var singleSpread = Math.Max(0.01, singleResult.Summary.RateSpreadSecPerDay);
        var stabilityGainPct = RoundTo(
            Clamp(((singleSpread - twinResult.Summary.RateSpreadSecPerDay) / singleSpread) * 100.0, 0.0, 99.5),
            1
        );
        var clampedHour = Math.Clamp(request.InspectionHour, 0, ReserveHours);

        return new IsochronismLabResponse(
            CalibreId: calibre.Id,
            CalibreCode: calibre.Code,
            ActiveArchitecture: arch,
            TemperatureC: request.TemperatureC,
            MagneticFieldGauss: request.MagneticFieldGauss,
            HairspringAlloy: alloy,
            ThermalDriftSecPerDay: thermalRate,
            MagneticRatePerturbationSecPerDay: magRate,
            MagneticAmplitudeLossDeg: magAmpLoss,
            InspectionHour: clampedHour,
            SingleBarrelSeries: singleResult.Series,
            TwinBarrelSeries: twinResult.Series,
            SingleBarrelSummary: singleResult.Summary,
            TwinBarrelSummary: twinResult.Summary,
            ActiveSummary: activeResult.Summary,
            IsochronismStabilityGainPct: stabilityGainPct,
            Checks: activeResult.Checks
        );
    }
}
