using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class ProductAgeGroupConfiguration : IEntityTypeConfiguration<ProductAgeGroup>
{
    public void Configure(EntityTypeBuilder<ProductAgeGroup> builder)
    {
        builder.ToTable("ProductAgeGroups");
        builder.HasKey(e => new { e.ProductID, e.AgeGroupID });

        builder.HasOne(e => e.Product).WithMany(p => p.ProductAgeGroups).HasForeignKey(e => e.ProductID).IsRequired().OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(e => e.AgeGroup).WithMany(p => p.ProductAgeGroups).HasForeignKey(e => e.AgeGroupID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
