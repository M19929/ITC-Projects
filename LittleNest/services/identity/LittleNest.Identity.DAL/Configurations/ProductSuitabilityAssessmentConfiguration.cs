using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class ProductSuitabilityAssessmentConfiguration : IEntityTypeConfiguration<ProductSuitabilityAssessment>
{
    public void Configure(EntityTypeBuilder<ProductSuitabilityAssessment> builder)
    {
        builder.ToTable("ProductSuitabilityAssessments");
        builder.HasKey(e => e.SuitabilityID);

        builder.Property(e => e.SuitabilityStatus).HasConversion<string>().HasMaxLength(30);
        builder.Property(e => e.Explanation).HasMaxLength(2000);

        builder.HasOne(e => e.Product).WithMany(p => p.ProductSuitabilityAssessments).HasForeignKey(e => e.ProductID).IsRequired().OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.ChildProfile).WithMany(p => p.ProductSuitabilityAssessments).HasForeignKey(e => e.ChildID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
