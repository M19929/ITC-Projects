using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class SellerOrderConfiguration : IEntityTypeConfiguration<SellerOrder>
{
    public void Configure(EntityTypeBuilder<SellerOrder> builder)
    {
        builder.ToTable("SellerOrders");
        builder.HasKey(e => e.SellerOrderID);

        builder.Property(e => e.Subtotal).HasPrecision(10, 2);
        builder.Property(e => e.Status).HasConversion<string>().HasMaxLength(30);

        builder.HasOne(e => e.Order).WithMany(p => p.SellerOrders).HasForeignKey(e => e.OrderID).IsRequired().OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.Seller).WithMany(p => p.SellerOrders).HasForeignKey(e => e.SellerID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
