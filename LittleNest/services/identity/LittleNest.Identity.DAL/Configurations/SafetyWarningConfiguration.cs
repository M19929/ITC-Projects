using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class SafetyWarningConfiguration : IEntityTypeConfiguration<SafetyWarning>
{
    public void Configure(EntityTypeBuilder<SafetyWarning> builder)
    {
        builder.ToTable("SafetyWarnings");
        builder.HasKey(e => e.WarningID);

        builder.Property(e => e.WarningText).HasMaxLength(1000);
        builder.Property(e => e.Severity).HasConversion<string>().HasMaxLength(30);

        builder.HasOne(e => e.ProductSafetyAssessment).WithMany(p => p.SafetyWarnings).HasForeignKey(e => e.AssessmentID).IsRequired().OnDelete(DeleteBehavior.Cascade);
    }
}
