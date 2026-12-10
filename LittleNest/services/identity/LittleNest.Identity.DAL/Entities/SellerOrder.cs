using System;
using System.Collections.Generic;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.DAL.Entities;

public class SellerOrder
{
    public int SellerOrderID { get; set; }

    public decimal Subtotal { get; set; }
    public OrderStatus Status { get; set; }

    public int OrderID { get; set; }
    public int SellerID { get; set; }

    public Order Order { get; set; } = null!;
    public Seller Seller { get; set; } = null!;

    public ICollection<OrderItem> OrderItems { get; set; } = new List<OrderItem>();
    public ICollection<Shipment> Shipments { get; set; } = new List<Shipment>();
}
