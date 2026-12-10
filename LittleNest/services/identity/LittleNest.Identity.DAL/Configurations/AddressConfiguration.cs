using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class AddressConfiguration : IEntityTypeConfiguration<Address>
{
    public void Configure(EntityTypeBuilder<Address> builder)
    {
        builder.ToTable("Addresses");
        builder.HasKey(e => e.AddressID);

        builder.Property(e => e.City).IsRequired().HasMaxLength(100);
        builder.Property(e => e.Street).IsRequired().HasMaxLength(150);
        builder.Property(e => e.BuildingNumber).HasMaxLength(20);
        builder.Property(e => e.ApartmentNumber).HasMaxLength(20);
        builder.Property(e => e.PostalCode).HasMaxLength(20);

        builder.HasOne(e => e.User).WithMany(p => p.Addresses).HasForeignKey(e => e.UserID).IsRequired().OnDelete(DeleteBehavior.Restrict);
    }
}
