using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class Shipment
{
    public int ShipmentId { get; set; }

    public int SellerOrderId { get; set; }

    public string? TrackingNumber { get; set; }

    public string ShippingStatus { get; set; } = null!;

    public DateTime? ShippedAt { get; set; }

    public DateTime? DeliveredAt { get; set; }

    public virtual SellerOrder SellerOrder { get; set; } = null!;
}
