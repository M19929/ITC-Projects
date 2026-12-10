using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class ProductImageConfiguration : IEntityTypeConfiguration<ProductImage>
{
    public void Configure(EntityTypeBuilder<ProductImage> builder)
    {
        builder.ToTable("ProductImages");
        builder.HasKey(e => e.ImageID);

        builder.Property(e => e.ImageURL).IsRequired().HasMaxLength(500);

        builder.HasOne(e => e.Product).WithMany(p => p.ProductImages).HasForeignKey(e => e.ProductID).IsRequired().OnDelete(DeleteBehavior.Cascade);
    }
}
