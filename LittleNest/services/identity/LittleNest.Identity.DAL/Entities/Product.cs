using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class Product
{
    public int ProductID { get; set; }

    public string ProductName { get; set; } = string.Empty;
    public string? Description { get; set; }
    public decimal Price { get; set; }
    public int? MinAgeMonths { get; set; }
    public int? MaxAgeMonths { get; set; }
    public int StockQuantity { get; set; }
    public string? SKU { get; set; }
    public bool IsActive { get; set; }
    public DateTime? CreatedAt { get; set; }

    public int CategoryID { get; set; }
    public int SellerID { get; set; }

    public Category Category { get; set; } = null!;
    public Seller Seller { get; set; } = null!;

    public ICollection<ProductImage> ProductImages { get; set; } = new List<ProductImage>();
    public ICollection<OrderItem> OrderItems { get; set; } = new List<OrderItem>();
    public ICollection<Review> Reviews { get; set; } = new List<Review>();
    public ICollection<ProductSafetyAssessment> ProductSafetyAssessments { get; set; } = new List<ProductSafetyAssessment>();
    public ICollection<FabricAnalysis> FabricAnalyses { get; set; } = new List<FabricAnalysis>();
    public ICollection<ProductSuitabilityAssessment> ProductSuitabilityAssessments { get; set; } = new List<ProductSuitabilityAssessment>();
    public ICollection<ProductMaterial> ProductMaterials { get; set; } = new List<ProductMaterial>();
    public ICollection<ProductAgeGroup> ProductAgeGroups { get; set; } = new List<ProductAgeGroup>();
    public ICollection<CartItem> CartItems { get; set; } = new List<CartItem>();
    public ICollection<WishlistItem> WishlistItems { get; set; } = new List<WishlistItem>();
    public ICollection<ProductComparisonItem> ProductComparisonItems { get; set; } = new List<ProductComparisonItem>();
    public ICollection<RecommendationItem> RecommendationItems { get; set; } = new List<RecommendationItem>();
}
