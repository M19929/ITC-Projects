using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class ReviewConfiguration : IEntityTypeConfiguration<Review>
{
    public void Configure(EntityTypeBuilder<Review> builder)
    {
        builder.ToTable("Reviews");
        builder.HasKey(e => e.ReviewID);

        builder.Property(e => e.Comment).HasMaxLength(2000);

        builder.HasOne(e => e.User).WithMany(p => p.Reviews).HasForeignKey(e => e.UserID).IsRequired().OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.Product).WithMany(p => p.Reviews).HasForeignKey(e => e.ProductID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
