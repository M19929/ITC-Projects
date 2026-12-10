using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class ChildProfileConfiguration : IEntityTypeConfiguration<ChildProfile>
{
    public void Configure(EntityTypeBuilder<ChildProfile> builder)
    {
        builder.ToTable("ChildProfiles");
        builder.HasKey(e => e.ChildID);

        builder.Property(e => e.ChildName).IsRequired().HasMaxLength(100);
        builder.Property(e => e.DateOfBirth).HasColumnType("date");
        builder.Property(e => e.Gender).HasConversion<string>().HasMaxLength(20);
        builder.Property(e => e.Interests).HasMaxLength(500);

        builder.HasOne(e => e.User).WithMany(p => p.ChildProfiles).HasForeignKey(e => e.UserID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
