using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class CategoryConfiguration : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> builder)
    {
        builder.ToTable("Categories");
        builder.HasKey(e => e.CategoryID);

        builder.Property(e => e.CategoryName).IsRequired().HasMaxLength(100);
        builder.Property(e => e.Description).HasMaxLength(500);

        builder.HasOne(e => e.Parent).WithMany(p => p.SubCategories).HasForeignKey(e => e.ParentCategoryID).IsRequired(false).OnDelete(DeleteBehavior.Restrict);
    }
}
