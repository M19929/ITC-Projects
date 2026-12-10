using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class RecommendationItem
{
    public int RecommendationID { get; set; }
    public int ProductID { get; set; }

    public decimal? Score { get; set; }
    public string? Explanation { get; set; }

    public Recommendation Recommendation { get; set; } = null!;
    public Product Product { get; set; } = null!;
}
