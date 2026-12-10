using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class OrderItemConfiguration : IEntityTypeConfiguration<OrderItem>
{
    public void Configure(EntityTypeBuilder<OrderItem> builder)
    {
        builder.ToTable("OrderItems");
        builder.HasKey(e => e.OrderItemID);

        builder.Property(e => e.UnitPrice).HasPrecision(10, 2);

        builder.HasOne(e => e.SellerOrder).WithMany(p => p.OrderItems).HasForeignKey(e => e.SellerOrderID).IsRequired().OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(e => e.Product).WithMany(p => p.OrderItems).HasForeignKey(e => e.ProductID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
