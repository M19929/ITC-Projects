using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class ProductComparisonConfiguration : IEntityTypeConfiguration<ProductComparison>
{
    public void Configure(EntityTypeBuilder<ProductComparison> builder)
    {
        builder.ToTable("ProductComparisons");
        builder.HasKey(e => e.ComparisonID);

        builder.HasOne(e => e.User).WithMany(p => p.ProductComparisons).HasForeignKey(e => e.UserID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
