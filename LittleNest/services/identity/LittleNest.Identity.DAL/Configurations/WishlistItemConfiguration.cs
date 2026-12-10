using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class WishlistItemConfiguration : IEntityTypeConfiguration<WishlistItem>
{
    public void Configure(EntityTypeBuilder<WishlistItem> builder)
    {
        builder.ToTable("WishlistItems");
        builder.HasKey(e => new { e.WishlistID, e.ProductID });

        builder.HasOne(e => e.Wishlist).WithMany(p => p.WishlistItems).HasForeignKey(e => e.WishlistID).IsRequired().OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(e => e.Product).WithMany(p => p.WishlistItems).HasForeignKey(e => e.ProductID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
