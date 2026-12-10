using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class OrderItem
{
    public int OrderItemID { get; set; }

    public int Quantity { get; set; }
    public decimal UnitPrice { get; set; }

    public int SellerOrderID { get; set; }
    public int ProductID { get; set; }

    public SellerOrder SellerOrder { get; set; } = null!;
    public Product Product { get; set; } = null!;
}
