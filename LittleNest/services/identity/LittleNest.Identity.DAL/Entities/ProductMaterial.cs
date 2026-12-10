using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class ProductMaterial
{
    public int ProductID { get; set; }
    public int MaterialID { get; set; }

    public decimal Percentage { get; set; } // NOT NULL decimal(5,2) in LittleNestDB

    public Product Product { get; set; } = null!;
    public Material Material { get; set; } = null!;
}
