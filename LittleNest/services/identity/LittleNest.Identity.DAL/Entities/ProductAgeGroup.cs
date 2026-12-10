using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class ProductAgeGroup
{
    public int ProductID { get; set; }
    public int AgeGroupID { get; set; }

    public Product Product { get; set; } = null!;
    public AgeGroup AgeGroup { get; set; } = null!;
}
