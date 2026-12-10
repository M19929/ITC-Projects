using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class RecommendationProduct
{
    public int RecommendationId { get; set; }

    public int ProductId { get; set; }

    public decimal? Score { get; set; }

    public string? Explanation { get; set; }

    public virtual Product Product { get; set; } = null!;

    public virtual Recommendation Recommendation { get; set; } = null!;
}
