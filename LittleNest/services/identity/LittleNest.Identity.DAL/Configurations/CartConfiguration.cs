using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class CartConfiguration : IEntityTypeConfiguration<Cart>
{
    public void Configure(EntityTypeBuilder<Cart> builder)
    {
        builder.ToTable("Carts");
        builder.HasKey(e => e.CartID);

        builder.HasOne(e => e.User).WithOne(p => p.Cart).HasForeignKey<Cart>(e => e.UserID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
