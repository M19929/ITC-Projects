using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class FabricAnalysisConfiguration : IEntityTypeConfiguration<FabricAnalysis>
{
    public void Configure(EntityTypeBuilder<FabricAnalysis> builder)
    {
        builder.ToTable("FabricAnalysis");
        builder.HasKey(e => e.FabricAnalysisID);

        builder.Property(e => e.FabricDescription).HasMaxLength(1000);
        builder.Property(e => e.CottonPercentage).HasPrecision(5, 2);
        builder.Property(e => e.AnalysisResult).HasMaxLength(2000);
        builder.Property(e => e.SourceType).HasMaxLength(100);

        builder.HasOne(e => e.Product).WithMany(p => p.FabricAnalyses).HasForeignKey(e => e.ProductID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
