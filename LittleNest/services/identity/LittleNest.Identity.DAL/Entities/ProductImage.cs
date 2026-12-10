using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class ProductImage
{
    public int ImageID { get; set; }

    public string ImageURL { get; set; } = string.Empty;
    public bool IsPrimary { get; set; }

    public int ProductID { get; set; }

    public Product Product { get; set; } = null!;
}
