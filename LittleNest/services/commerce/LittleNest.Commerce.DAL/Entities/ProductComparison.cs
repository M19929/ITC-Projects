using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class ProductComparison
{
    public int ComparisonId { get; set; }

    public int UserId { get; set; }

    public DateTime? CreatedAt { get; set; }

    public virtual User User { get; set; } = null!;

    public virtual ICollection<Product> Products { get; set; } = new List<Product>();
}
