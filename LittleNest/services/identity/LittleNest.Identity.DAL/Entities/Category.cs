using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class Category
{
    public int CategoryID { get; set; }

    public string CategoryName { get; set; } = string.Empty;
    public string? Description { get; set; }

    public int? ParentCategoryID { get; set; }

    public Category? Parent { get; set; }

    public ICollection<Product> Products { get; set; } = new List<Product>();
    public ICollection<Category> SubCategories { get; set; } = new List<Category>();
}
