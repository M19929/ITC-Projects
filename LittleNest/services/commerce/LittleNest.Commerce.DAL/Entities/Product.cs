using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class Product
{
    public int ProductId { get; set; }

    public string ProductName { get; set; } = null!;

    public string? Description { get; set; }

    public decimal Price { get; set; }

    public int? MinAgeMonths { get; set; }

    public int? MaxAgeMonths { get; set; }

    public int StockQuantity { get; set; }

    public string? Sku { get; set; }

    public bool IsActive { get; set; }

    public DateTime? CreatedAt { get; set; }

    public int SellerId { get; set; }

    public int CategoryId { get; set; }

    public virtual ICollection<CartItem> CartItems { get; set; } = new List<CartItem>();

    public virtual Category Category { get; set; } = null!;

    public virtual ICollection<FabricAnalysis> FabricAnalyses { get; set; } = new List<FabricAnalysis>();

    public virtual ICollection<OrderItem> OrderItems { get; set; } = new List<OrderItem>();

    public virtual ICollection<ProductImage> ProductImages { get; set; } = new List<ProductImage>();

    public virtual ICollection<ProductMaterial> ProductMaterials { get; set; } = new List<ProductMaterial>();

    public virtual ICollection<ProductSafetyAssessment> ProductSafetyAssessments { get; set; } = new List<ProductSafetyAssessment>();

    public virtual ICollection<ProductSuitabilityAssessment> ProductSuitabilityAssessments { get; set; } = new List<ProductSuitabilityAssessment>();

    public virtual ICollection<RecommendationProduct> RecommendationProducts { get; set; } = new List<RecommendationProduct>();

    public virtual ICollection<Review> Reviews { get; set; } = new List<Review>();

    public virtual Seller Seller { get; set; } = null!;

    public virtual ICollection<WishlistItem> WishlistItems { get; set; } = new List<WishlistItem>();

    public virtual ICollection<AgeGroup> AgeGroups { get; set; } = new List<AgeGroup>();

    public virtual ICollection<ProductComparison> Comparisons { get; set; } = new List<ProductComparison>();
}
