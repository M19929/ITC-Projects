using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class ProductComparisonItemConfiguration : IEntityTypeConfiguration<ProductComparisonItem>
{
    public void Configure(EntityTypeBuilder<ProductComparisonItem> builder)
    {
        builder.ToTable("ComparisonProducts");
        builder.HasKey(e => new { e.ComparisonID, e.ProductID });

        builder.HasOne(e => e.ProductComparison).WithMany(p => p.ProductComparisonItems).HasForeignKey(e => e.ComparisonID).IsRequired().OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(e => e.Product).WithMany(p => p.ProductComparisonItems).HasForeignKey(e => e.ProductID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
