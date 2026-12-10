using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class ProductComparison
{
    public int ComparisonID { get; set; }

    public DateTime? CreatedAt { get; set; }

    public int UserID { get; set; }

    public User User { get; set; } = null!;

    public ICollection<ProductComparisonItem> ProductComparisonItems { get; set; } = new List<ProductComparisonItem>();
}
