using Chronos.Domain.Models;

namespace Chronos.Domain.Catalog;

public static class HorologyCatalog
{
    public const long UsdExchangeRate = 25_300L;
    public const long EnterpriseLicenseVnd = 26_900_000L;
    public const long CollectorDepositVnd = 50_000_000L;
    public const long EngravingFeeVnd = 15_000_000L;
    public const int EngravingMaxLength = 24;

    public static readonly IReadOnlyDictionary<string, CalibreSpec> Calibres =
        new Dictionary<string, CalibreSpec>(StringComparer.OrdinalIgnoreCase)
        {
            ["t01"] = new(
                "t01",
                "CAL. CHR-T01",
                "Chronos Tourbillon T-01",
                2_480_000_000L,
                28_800,
                4.0,
                72.0,
                42,
                312,
                true,
                8.6,
                298.0,
                1.1,
                0.1
            ),
            ["rattrapante"] = new(
                "rattrapante",
                "CAL. CHR-R02",
                "Chronos Split-Seconds Rattrapante",
                3_150_000_000L,
                36_000,
                5.0,
                65.0,
                48,
                396,
                true,
                9.4,
                292.0,
                0.7,
                0.1
            ),
            ["perpetual"] = new(
                "perpetual",
                "CAL. CHR-P03",
                "Chronos Perpetual Skeleton",
                3_690_000_000L,
                28_800,
                4.0,
                80.0,
                51,
                448,
                true,
                10.2,
                304.0,
                0.9,
                0.1
            ),
        };

    public static readonly IReadOnlyDictionary<string, CaseMetalOption> CaseMetals =
        new Dictionary<string, CaseMetalOption>(StringComparer.OrdinalIgnoreCase)
        {
            ["rose-gold"] = new("rose-gold", "18K Rose Gold (5N)", "Au750 / Cu205 / Ag45", 0L),
            ["titanium"] = new("titanium", "Grade-5 Brushed Titanium", "Ti-6Al-4V Micro-Blasted", -120_000_000L),
            ["forged-carbon"] = new("forged-carbon", "Forged Carbon NTPT", "600-Ply Forged Composite", 180_000_000L),
            ["platinum"] = new("platinum", "Platinum 950", "Pt950 / Ru50 Mirror Anglage", 460_000_000L),
        };

    public static readonly IReadOnlyDictionary<string, DialFinishOption> DialFinishes =
        new Dictionary<string, DialFinishOption>(StringComparer.OrdinalIgnoreCase)
        {
            ["obsidian"] = new("obsidian", "Obsidian Openworked", 0L),
            ["geneva"] = new("geneva", "Cotes de Geneve Ruthenium", 65_000_000L),
            ["midnight"] = new("midnight", "Guilloche Midnight Blue", 85_000_000L),
            ["champagne"] = new("champagne", "Champagne Gold Skeleton", 110_000_000L),
        };

    public static readonly IReadOnlyDictionary<string, StrapOption> Straps =
        new Dictionary<string, StrapOption>(StringComparer.OrdinalIgnoreCase)
        {
            ["alligator"] = new("alligator", "Hand-Stitched Alligator", 0L),
            ["fkm-rubber"] = new("fkm-rubber", "FKM Racing Rubber", -25_000_000L),
            ["ti-bracelet"] = new("ti-bracelet", "Brushed Titanium Bracelet", 145_000_000L),
            ["alcantara"] = new("alcantara", "Midnight Alcantara", 35_000_000L),
        };
}
