using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class ProductConfiguration : IEntityTypeConfiguration<Product>
{
    public void Configure(EntityTypeBuilder<Product> builder)
    {
        builder.ToTable("Products");
        builder.HasKey(e => e.ProductID);

        builder.Property(e => e.ProductName).IsRequired().HasMaxLength(200);
        builder.Property(e => e.Description).HasMaxLength(2000);
        builder.Property(e => e.Price).HasPrecision(10, 2);
        builder.Property(e => e.SKU).HasMaxLength(100);
        builder.HasIndex(e => e.SKU).IsUnique();

        builder.HasOne(e => e.Category).WithMany(p => p.Products).HasForeignKey(e => e.CategoryID).IsRequired().OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.Seller).WithMany(p => p.Products).HasForeignKey(e => e.SellerID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
