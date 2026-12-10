using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class ProductSafetyAssessmentConfiguration : IEntityTypeConfiguration<ProductSafetyAssessment>
{
    public void Configure(EntityTypeBuilder<ProductSafetyAssessment> builder)
    {
        builder.ToTable("ProductSafetyAssessments");
        builder.HasKey(e => e.AssessmentID);

        builder.Property(e => e.SafetyStatus).HasConversion<string>().HasMaxLength(30);
        builder.Property(e => e.AssessmentResult).HasMaxLength(2000);
        builder.Property(e => e.SourceReference).HasMaxLength(500);
        builder.Property(e => e.ModelVersion).HasMaxLength(100);

        builder.HasOne(e => e.Product).WithMany(p => p.ProductSafetyAssessments).HasForeignKey(e => e.ProductID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
