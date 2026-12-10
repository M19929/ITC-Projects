using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class Address
{
    public int AddressID { get; set; }

    public string City { get; set; } = string.Empty;
    public string Street { get; set; } = string.Empty;
    public string? BuildingNumber { get; set; }
    public string? ApartmentNumber { get; set; }
    public string? PostalCode { get; set; }

    public int UserID { get; set; }

    public User User { get; set; } = null!;

    public ICollection<Order> Orders { get; set; } = new List<Order>();
}
