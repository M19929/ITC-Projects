using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class ProductComparisonItem
{
    public int ComparisonID { get; set; }
    public int ProductID { get; set; }

    public ProductComparison ProductComparison { get; set; } = null!;
    public Product Product { get; set; } = null!;
}
