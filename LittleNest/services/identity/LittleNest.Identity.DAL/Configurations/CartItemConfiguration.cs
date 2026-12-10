using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class CartItemConfiguration : IEntityTypeConfiguration<CartItem>
{
    public void Configure(EntityTypeBuilder<CartItem> builder)
    {
        builder.ToTable("CartItems");
        builder.HasKey(e => new { e.CartID, e.ProductID });

        builder.HasOne(e => e.Cart).WithMany(p => p.CartItems).HasForeignKey(e => e.CartID).IsRequired().OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(e => e.Product).WithMany(p => p.CartItems).HasForeignKey(e => e.ProductID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
