using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class FabricAnalysis
{
    public int FabricAnalysisID { get; set; }

    public DateTime? AnalysisDate { get; set; }
    public string? FabricDescription { get; set; }
    public decimal? CottonPercentage { get; set; }
    public string? AnalysisResult { get; set; }
    public string? SourceType { get; set; }

    public int ProductID { get; set; }

    public Product Product { get; set; } = null!;
}
