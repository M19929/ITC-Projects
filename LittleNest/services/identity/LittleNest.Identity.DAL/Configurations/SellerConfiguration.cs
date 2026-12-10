using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class SellerConfiguration : IEntityTypeConfiguration<Seller>
{
    public void Configure(EntityTypeBuilder<Seller> builder)
    {
        builder.ToTable("Sellers");
        builder.HasKey(e => e.SellerID);

        builder.Property(e => e.StoreName).IsRequired().HasMaxLength(150);
        builder.Property(e => e.StoreDescription).HasMaxLength(1000);
        builder.Property(e => e.ApprovalStatus).HasConversion<string>().HasMaxLength(30);

        builder.HasOne(e => e.User).WithOne(p => p.Seller).HasForeignKey<Seller>(e => e.UserID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
