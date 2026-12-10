using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class AgeGroup
{
    public int AgeGroupId { get; set; }

    public string GroupName { get; set; } = null!;

    public int MinAgeMonths { get; set; }

    public int MaxAgeMonths { get; set; }

    public virtual ICollection<Product> Products { get; set; } = new List<Product>();
}
