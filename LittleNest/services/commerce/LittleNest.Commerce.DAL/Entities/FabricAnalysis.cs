using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class FabricAnalysis
{
    public int FabricAnalysisId { get; set; }

    public int ProductId { get; set; }

    public DateTime? AnalysisDate { get; set; }

    public string? FabricDescription { get; set; }

    public decimal? CottonPercentage { get; set; }

    public string? AnalysisResult { get; set; }

    public string? SourceType { get; set; }

    public virtual Product Product { get; set; } = null!;
}
