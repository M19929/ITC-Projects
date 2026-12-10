using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class AgeGroupConfiguration : IEntityTypeConfiguration<AgeGroup>
{
    public void Configure(EntityTypeBuilder<AgeGroup> builder)
    {
        builder.ToTable("AgeGroups");
        builder.HasKey(e => e.AgeGroupID);

        builder.Property(e => e.GroupName).IsRequired().HasMaxLength(100);
    }
}
