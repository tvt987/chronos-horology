using System.Text.Json;
using Chronos.Domain.Models;
using Chronos.Domain.Services;
using Xunit;

namespace Chronos.VaultApi.Tests;

public sealed class GoldenVectorsParityTests
{
    private readonly CoscTimegrapherEngine _engine = new();

    private static string ResolveGoldenVectorsPath()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(dir.FullName, "tests", "golden_vectors.json");
            if (File.Exists(candidate))
            {
                return candidate;
            }
            dir = dir.Parent;
        }
        throw new FileNotFoundException("Could not locate shared tests/golden_vectors.json from test output directory.");
    }

    private static JsonDocument LoadGoldenDocument() =>
        JsonDocument.Parse(File.ReadAllText(ResolveGoldenVectorsPath()));

    [Fact]
    public void G01_GearTrainSpecification_MatchesAdr001PeriodsDirectionsAndReductionRatios()
    {
        using var doc = LoadGoldenDocument();
        var spec = doc.RootElement.GetProperty("gearTrainSpecification");

        Assert.Equal(CoscTimegrapherEngine.EscapeWheelTeeth, spec.GetProperty("escapeWheelTeeth").GetInt32());

        var expectedById = new Dictionary<string, (double Period, string Dir, int Sign)>
        {
            ["tourbillon"] = (CoscTimegrapherEngine.TourbillonPeriodSec, "-Z", -1),
            ["fourthWheel"] = (CoscTimegrapherEngine.FourthWheelPeriodSec, "-Z", -1),
            ["thirdWheel"] = (CoscTimegrapherEngine.ThirdWheelPeriodSec, "+Z", 1),
            ["centerWheel"] = (CoscTimegrapherEngine.CenterWheelPeriodSec, "-Z", -1),
            ["hourWheel"] = (CoscTimegrapherEngine.HourWheelPeriodSec, "-Z", -1),
            ["mainspringBarrel"] = (CoscTimegrapherEngine.BarrelPeriodSec, "+Z", 1),
        };

        foreach (var el in spec.GetProperty("elements").EnumerateArray())
        {
            var id = el.GetProperty("id").GetString()!;
            Assert.True(expectedById.TryGetValue(id, out var csharpSpec));
            Assert.Equal(csharpSpec.Period, el.GetProperty("periodSec").GetDouble(), 6);
            Assert.Equal(csharpSpec.Dir, el.GetProperty("direction").GetString());
            Assert.Equal(csharpSpec.Sign, el.GetProperty("sign").GetInt32());
        }

        Assert.Equal(7.5, CoscTimegrapherEngine.ThirdWheelPeriodSec / CoscTimegrapherEngine.FourthWheelPeriodSec, 6);
        Assert.Equal(8.0, CoscTimegrapherEngine.CenterWheelPeriodSec / CoscTimegrapherEngine.ThirdWheelPeriodSec, 6);
        Assert.Equal(12.0, CoscTimegrapherEngine.HourWheelPeriodSec / CoscTimegrapherEngine.CenterWheelPeriodSec, 6);
    }

    [Fact]
    public void G02_KinematicsAndTimeWarp_ClampsBalanceTo4HzAnd5HzAcross60xAnd3600xWarp()
    {
        using var doc = LoadGoldenDocument();
        var vectors = doc.RootElement.GetProperty("kinematicsAndTimeWarpVectors");

        foreach (var vec in vectors.EnumerateArray())
        {
            var req = new MovementKinematicsRequest(
                CalibreId: vec.GetProperty("calibreId").GetString()!,
                WallClockSec: vec.GetProperty("wallClockSec").GetDouble(),
                TimeWarp: vec.GetProperty("timeWarp").GetInt32(),
                PowerReserveHours: vec.GetProperty("powerReserveHours").GetDouble(),
                ChronoElapsedMs: 0.0,
                WindingBoostRad: vec.GetProperty("windingBoostRad").GetDouble()
            );

            var actual = _engine.EvaluateTimeWarpedKinematics(req);
            var exp = vec.GetProperty("expected");

            Assert.Equal(exp.GetProperty("effectiveGearSimSec").GetDouble(), actual.EffectiveGearSimSec, 5);
            Assert.Equal(exp.GetProperty("clampedBalanceFrequencyHz").GetDouble(), actual.ClampedBalanceFrequencyHz, 5);
            Assert.Equal(exp.GetProperty("clampedBalanceFrequencyVph").GetInt32(), actual.ClampedBalanceFrequencyVph);
            Assert.Equal(exp.GetProperty("tourbillonCageRad").GetDouble(), actual.TourbillonCageRad, 5);
            Assert.Equal(exp.GetProperty("fourthWheelRad").GetDouble(), actual.FourthWheelRad, 5);
            Assert.Equal(exp.GetProperty("thirdWheelRad").GetDouble(), actual.ThirdWheelRad, 5);
            Assert.Equal(exp.GetProperty("centerWheelRad").GetDouble(), actual.CenterWheelRad, 5);
            Assert.Equal(exp.GetProperty("hourWheelUnwrappedRad").GetDouble(), actual.HourWheelUnwrappedRad, 5);
            Assert.Equal(exp.GetProperty("hourHandRad").GetDouble(), actual.HourHandRad, 5);
            Assert.Equal(exp.GetProperty("minuteHandRad").GetDouble(), actual.MinuteHandRad, 5);
            Assert.Equal(exp.GetProperty("mainspringBarrelRad").GetDouble(), actual.MainspringBarrelRad, 5);
            Assert.Equal(exp.GetProperty("balanceWheelRad").GetDouble(), actual.BalanceWheelRad, 5);
            Assert.Equal(exp.GetProperty("hairspringScale").GetDouble(), actual.HairspringScale, 5);
            Assert.Equal(exp.GetProperty("escapeWheelRad").GetDouble(), actual.EscapeWheelRad, 5);
        }

        var w60 = _engine.EvaluateTimeWarpedKinematics(new MovementKinematicsRequest("t01", 1.0625, 60, 72.0));
        var w3600 = _engine.EvaluateTimeWarpedKinematics(new MovementKinematicsRequest("t01", 1.0625, 3600, 72.0));
        Assert.Equal(w60.BalanceWheelRad, w3600.BalanceWheelRad, 6);
        Assert.Equal(w60.HairspringScale, w3600.HairspringScale, 6);
        Assert.Equal(60.0, Math.Abs(w3600.TourbillonCageRad / w60.TourbillonCageRad), 4);
    }

    [Fact]
    public void G03_CoscIso3159Audit_MatchesAllSixPositionGoldenVectors()
    {
        using var doc = LoadGoldenDocument();
        var corridor = doc.RootElement.GetProperty("coscIso3159Corridor");
        Assert.Equal(CoscTimegrapherEngine.CoscRateMin, corridor.GetProperty("minDailyRateSecPerDay").GetDouble(), 4);
        Assert.Equal(CoscTimegrapherEngine.CoscRateMax, corridor.GetProperty("maxDailyRateSecPerDay").GetDouble(), 4);

        foreach (var vec in doc.RootElement.GetProperty("coscAuditVectors").EnumerateArray())
        {
            var actual = _engine.ComputeSixPositionCoscAudit(
                vec.GetProperty("calibreId").GetString()!,
                vec.GetProperty("powerReserveHours").GetDouble(),
                vec.GetProperty("temperatureC").GetInt32()
            );
            var exp = vec.GetProperty("expected");

            Assert.Equal(exp.GetProperty("calibreCode").GetString(), actual.CalibreCode);
            Assert.Equal(exp.GetProperty("meanDailyRate").GetDouble(), actual.MeanDailyRate, 2);
            Assert.Equal(exp.GetProperty("meanVariation").GetDouble(), actual.MeanVariation, 2);
            Assert.Equal(exp.GetProperty("greatestVariation").GetDouble(), actual.GreatestVariation, 2);
            Assert.Equal(exp.GetProperty("verticalHorizontalDiff").GetDouble(), actual.VerticalHorizontalDiff, 2);
            Assert.Equal(exp.GetProperty("averageAmplitudeDeg").GetDouble(), actual.AverageAmplitudeDeg, 1);
            Assert.Equal(exp.GetProperty("beatErrorMs").GetDouble(), actual.BeatErrorMs, 2);
            Assert.Equal(exp.GetProperty("coscCertified").GetBoolean(), actual.CoscCertified);

            var expPositions = exp.GetProperty("positions");
            Assert.Equal(expPositions.GetArrayLength(), actual.Positions.Count);
            var idx = 0;
            foreach (var expPos in expPositions.EnumerateArray())
            {
                var actPos = actual.Positions[idx++];
                Assert.Equal(expPos.GetProperty("id").GetString(), actPos.PositionId);
                Assert.Equal(expPos.GetProperty("rateSecPerDay").GetDouble(), actPos.RateSecPerDay, 2);
                Assert.Equal(expPos.GetProperty("amplitudeDeg").GetDouble(), actPos.AmplitudeDeg, 1);
                Assert.Equal(expPos.GetProperty("beatErrorMs").GetDouble(), actPos.BeatErrorMs, 2);
                Assert.Equal(expPos.GetProperty("withinTolerance").GetBoolean(), actPos.WithinTolerance);
            }
        }
    }

    [Fact]
    public void G04_WitschiImpulseMarkersAndTimegrapher_MatchesGoldenVectors()
    {
        using var doc = LoadGoldenDocument();
        var markers = doc.RootElement.GetProperty("witschiImpulseMarkers");

        Assert.Equal(0.14, CoscTimegrapherEngine.WitschiUnlockingPhase, 4);
        Assert.Equal(0.24, CoscTimegrapherEngine.WitschiPalletImpulsePhase, 4);
        Assert.Equal(0.36, CoscTimegrapherEngine.WitschiEscapeDropPhase, 4);
        Assert.Equal(CoscTimegrapherEngine.WitschiUnlockingPhase, markers.GetProperty("unlockingPhase").GetDouble(), 4);
        Assert.Equal(CoscTimegrapherEngine.WitschiPalletImpulsePhase, markers.GetProperty("palletImpulsePhase").GetDouble(), 4);
        Assert.Equal(CoscTimegrapherEngine.WitschiEscapeDropPhase, markers.GetProperty("escapeDropPhase").GetDouble(), 4);

        var mUnlock = _engine.ComputeAcousticImpulseMagnitude(0.14, 300.0);
        var mValley1 = _engine.ComputeAcousticImpulseMagnitude(0.19, 300.0);
        var mImpulse = _engine.ComputeAcousticImpulseMagnitude(0.24, 300.0);
        var mValley2 = _engine.ComputeAcousticImpulseMagnitude(0.30, 300.0);
        var mDrop = _engine.ComputeAcousticImpulseMagnitude(0.36, 300.0);
        Assert.True(mUnlock > mValley1);
        Assert.True(mImpulse > mUnlock);
        Assert.True(mImpulse > mValley2);
        Assert.True(mDrop > mValley2);

        foreach (var sample in markers.GetProperty("samples").EnumerateArray())
        {
            var phase = sample.GetProperty("phase").GetDouble();
            var amp = sample.GetProperty("amplitudeDeg").GetDouble();
            Assert.Equal(sample.GetProperty("expectedMagnitude").GetDouble(), _engine.ComputeAcousticImpulseMagnitude(phase, amp), 3);
            Assert.Equal(sample.GetProperty("expectedEnvelope").GetDouble(), _engine.ComputeAcousticImpulseEnvelope(phase, amp), 3);
        }

        foreach (var vec in doc.RootElement.GetProperty("timegrapherVectors").EnumerateArray())
        {
            var req = new TimegrapherLabRequest(
                CalibreId: vec.GetProperty("calibreId").GetString()!,
                RegulatorOffsetSecPerDay: vec.GetProperty("regulatorOffsetSecPerDay").GetDouble(),
                BeatErrorMs: vec.GetProperty("beatErrorMs").GetDouble(),
                LiftAngleDeg: vec.GetProperty("liftAngleDeg").GetDouble(),
                Position: vec.GetProperty("position").GetString()!,
                PowerReserveHours: vec.GetProperty("powerReserveHours").GetDouble(),
                TemperatureC: vec.GetProperty("temperatureC").GetInt32()
            );

            var actual = _engine.EvaluateTimegrapher(req);
            var exp = vec.GetProperty("expected");

            Assert.Equal(exp.GetProperty("calibreCode").GetString(), actual.CalibreCode);
            Assert.Equal(exp.GetProperty("frequencyVph").GetInt32(), actual.FrequencyVph);
            Assert.Equal(exp.GetProperty("frequencyHz").GetDouble(), actual.FrequencyHz, 3);
            Assert.Equal(exp.GetProperty("beatPeriodMs").GetDouble(), actual.BeatPeriodMs, 1);
            Assert.Equal(exp.GetProperty("effectiveRateSecPerDay").GetDouble(), actual.EffectiveRateSecPerDay, 2);
            Assert.Equal(exp.GetProperty("amplitudeDeg").GetDouble(), actual.AmplitudeDeg, 1);
            Assert.Equal(exp.GetProperty("beatErrorMs").GetDouble(), actual.BeatErrorMs, 2);
            Assert.Equal(exp.GetProperty("liftAngleDeg").GetDouble(), actual.LiftAngleDeg, 1);
            Assert.Equal(exp.GetProperty("slopePxPerSec").GetDouble(), actual.SlopePxPerSec, 2);
            Assert.Equal(exp.GetProperty("lineSeparationPx").GetDouble(), actual.LineSeparationPx, 2);
            Assert.Equal(exp.GetProperty("coscRatePass").GetBoolean(), actual.CoscRatePass);
            Assert.Equal(exp.GetProperty("coscAmplitudePass").GetBoolean(), actual.CoscAmplitudePass);
            Assert.Equal(exp.GetProperty("coscBeatErrorPass").GetBoolean(), actual.CoscBeatErrorPass);
            Assert.Equal(exp.GetProperty("coscPass").GetBoolean(), actual.CoscPass);
            Assert.Equal(exp.GetProperty("gradeLabel").GetString(), actual.GradeLabel);
        }
    }
}
