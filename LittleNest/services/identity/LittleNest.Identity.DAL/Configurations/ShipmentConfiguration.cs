using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class ShipmentConfiguration : IEntityTypeConfiguration<Shipment>
{
    public void Configure(EntityTypeBuilder<Shipment> builder)
    {
        builder.ToTable("Shipments");
        builder.HasKey(e => e.ShipmentID);

        builder.Property(e => e.TrackingNumber).HasMaxLength(100);
        builder.Property(e => e.ShippingStatus).HasConversion<string>().HasMaxLength(30);

        builder.HasOne(e => e.SellerOrder).WithMany(p => p.Shipments).HasForeignKey(e => e.SellerOrderID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
