using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class RecommendationItemConfiguration : IEntityTypeConfiguration<RecommendationItem>
{
    public void Configure(EntityTypeBuilder<RecommendationItem> builder)
    {
        builder.ToTable("RecommendationProducts");
        builder.HasKey(e => new { e.RecommendationID, e.ProductID });

        builder.Property(e => e.Score).HasPrecision(5, 2);
        builder.Property(e => e.Explanation).HasMaxLength(1000);

        builder.HasOne(e => e.Recommendation).WithMany(p => p.RecommendationItems).HasForeignKey(e => e.RecommendationID).IsRequired().OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(e => e.Product).WithMany(p => p.RecommendationItems).HasForeignKey(e => e.ProductID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
