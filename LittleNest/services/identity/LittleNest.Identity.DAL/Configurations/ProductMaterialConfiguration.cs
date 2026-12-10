using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class ProductMaterialConfiguration : IEntityTypeConfiguration<ProductMaterial>
{
    public void Configure(EntityTypeBuilder<ProductMaterial> builder)
    {
        builder.ToTable("ProductMaterials");
        builder.HasKey(e => new { e.ProductID, e.MaterialID });

        builder.Property(e => e.Percentage).HasPrecision(5, 2);

        builder.HasOne(e => e.Product).WithMany(p => p.ProductMaterials).HasForeignKey(e => e.ProductID).IsRequired().OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(e => e.Material).WithMany(p => p.ProductMaterials).HasForeignKey(e => e.MaterialID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
