using System;
using System.Collections.Generic;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.DAL.Entities;

public class Shipment
{
    public int ShipmentID { get; set; }

    public string? TrackingNumber { get; set; }
    public ShippingStatus ShippingStatus { get; set; }
    public DateTime? ShippedAt { get; set; }
    public DateTime? DeliveredAt { get; set; }

    public int SellerOrderID { get; set; }

    public SellerOrder SellerOrder { get; set; } = null!;
}
