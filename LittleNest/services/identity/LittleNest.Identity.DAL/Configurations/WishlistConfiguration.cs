using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class WishlistConfiguration : IEntityTypeConfiguration<Wishlist>
{
    public void Configure(EntityTypeBuilder<Wishlist> builder)
    {
        builder.ToTable("Wishlists");
        builder.HasKey(e => e.WishlistID);

        builder.HasOne(e => e.User).WithOne(p => p.Wishlist).HasForeignKey<Wishlist>(e => e.UserID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
