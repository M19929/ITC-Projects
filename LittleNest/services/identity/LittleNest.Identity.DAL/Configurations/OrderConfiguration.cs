using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class OrderConfiguration : IEntityTypeConfiguration<Order>
{
    public void Configure(EntityTypeBuilder<Order> builder)
    {
        builder.ToTable("Orders");
        builder.HasKey(e => e.OrderID);

        builder.Property(e => e.TotalAmount).HasPrecision(10, 2);
        builder.Property(e => e.OrderStatus).HasConversion<string>().HasMaxLength(30);

        builder.HasOne(e => e.User).WithMany(p => p.Orders).HasForeignKey(e => e.UserID).IsRequired().OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.Address).WithMany(p => p.Orders).HasForeignKey(e => e.AddressID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
