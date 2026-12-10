using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class Material
{
    public int MaterialID { get; set; }

    public string MaterialName { get; set; } = string.Empty;
    public string? Description { get; set; }

    public ICollection<ProductMaterial> ProductMaterials { get; set; } = new List<ProductMaterial>();
}
