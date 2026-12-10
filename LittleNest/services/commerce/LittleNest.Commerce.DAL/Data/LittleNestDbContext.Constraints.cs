using LittleNest.Commerce.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Commerce.DAL.Data;

/// <summary>
/// Domain CHECK constraints from the team's reference schema (database/SQLQuery1.sql review, see
/// docs/DATABASE.md). The API validates the same rules first and answers 400; these are the last line of
/// defence for anything that writes to the database directly.
/// </summary>
public partial class LittleNestDbContext
{
    partial void OnModelCreatingPartial(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<AgeGroup>().ToTable(t =>
            t.HasCheckConstraint("CK_AgeGroups_Age", "[MinAgeMonths] >= 0 AND [MaxAgeMonths] >= [MinAgeMonths]"));

        modelBuilder.Entity<Product>().ToTable(t =>
        {
            t.HasCheckConstraint("CK_Products_Price", "[Price] >= 0");
            t.HasCheckConstraint("CK_Products_Stock", "[StockQuantity] >= 0");
            t.HasCheckConstraint("CK_Products_Age", "[MinAgeMonths] IS NULL OR [MaxAgeMonths] IS NULL OR [MaxAgeMonths] >= [MinAgeMonths]");
        });

        modelBuilder.Entity<ProductMaterial>().ToTable(t =>
            t.HasCheckConstraint("CK_ProductMaterials_Percentage", "[Percentage] >= 0 AND [Percentage] <= 100"));

        modelBuilder.Entity<CartItem>().ToTable(t =>
            t.HasCheckConstraint("CK_CartItems_Quantity", "[Quantity] > 0"));

        modelBuilder.Entity<Order>().ToTable(t =>
            t.HasCheckConstraint("CK_Orders_TotalAmount", "[TotalAmount] >= 0"));

        modelBuilder.Entity<SellerOrder>().ToTable(t =>
            t.HasCheckConstraint("CK_SellerOrders_Subtotal", "[Subtotal] >= 0"));

        modelBuilder.Entity<OrderItem>().ToTable(t =>
        {
            t.HasCheckConstraint("CK_OrderItems_Quantity", "[Quantity] > 0");
            t.HasCheckConstraint("CK_OrderItems_UnitPrice", "[UnitPrice] >= 0");
        });

        modelBuilder.Entity<Payment>().ToTable(t =>
            t.HasCheckConstraint("CK_Payments_Amount", "[Amount] >= 0"));

        modelBuilder.Entity<Review>().ToTable(t =>
            t.HasCheckConstraint("CK_Reviews_Rating", "[Rating] BETWEEN 1 AND 5"));

        modelBuilder.Entity<FabricAnalysis>().ToTable(t =>
            t.HasCheckConstraint("CK_FabricAnalysis_Cotton", "[CottonPercentage] BETWEEN 0 AND 100"));
    }
}
