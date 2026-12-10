using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class PaymentConfiguration : IEntityTypeConfiguration<Payment>
{
    public void Configure(EntityTypeBuilder<Payment> builder)
    {
        builder.ToTable("Payments");
        builder.HasKey(e => e.PaymentID);

        builder.Property(e => e.Amount).HasPrecision(10, 2);
        builder.Property(e => e.PaymentMethod).HasConversion<string>().HasMaxLength(30);
        builder.Property(e => e.PaymentStatus).HasConversion<string>().HasMaxLength(30);
        builder.Property(e => e.TransactionReference).HasMaxLength(255);

        builder.HasOne(e => e.Order).WithMany(p => p.Payments).HasForeignKey(e => e.OrderID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
