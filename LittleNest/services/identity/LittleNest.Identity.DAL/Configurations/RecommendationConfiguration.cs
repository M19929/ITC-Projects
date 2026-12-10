using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class RecommendationConfiguration : IEntityTypeConfiguration<Recommendation>
{
    public void Configure(EntityTypeBuilder<Recommendation> builder)
    {
        builder.ToTable("Recommendations");
        builder.HasKey(e => e.RecommendationID);

        builder.Property(e => e.RecommendationReason).HasMaxLength(1000);

        builder.HasOne(e => e.User).WithMany(p => p.Recommendations).HasForeignKey(e => e.UserID).IsRequired().OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.ChildProfile).WithMany(p => p.Recommendations).HasForeignKey(e => e.ChildID).IsRequired(false).OnDelete(DeleteBehavior.Restrict);
    }
}
