using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class AgeGroup
{
    public int AgeGroupID { get; set; }

    public string GroupName { get; set; } = string.Empty;
    public int MinAgeMonths { get; set; }
    public int MaxAgeMonths { get; set; }

    public ICollection<ProductAgeGroup> ProductAgeGroups { get; set; } = new List<ProductAgeGroup>();
}
