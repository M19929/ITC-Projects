using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class SellerOrder
{
    public int SellerOrderId { get; set; }

    public int OrderId { get; set; }

    public int SellerId { get; set; }

    public decimal Subtotal { get; set; }

    public string Status { get; set; } = null!;

    public virtual Order Order { get; set; } = null!;

    public virtual ICollection<OrderItem> OrderItems { get; set; } = new List<OrderItem>();

    public virtual Seller Seller { get; set; } = null!;

    public virtual ICollection<Shipment> Shipments { get; set; } = new List<Shipment>();
}
