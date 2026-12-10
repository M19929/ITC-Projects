using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class OrderItem
{
    public int OrderItemId { get; set; }

    public int SellerOrderId { get; set; }

    public int ProductId { get; set; }

    public int Quantity { get; set; }

    public decimal UnitPrice { get; set; }

    public virtual Product Product { get; set; } = null!;

    public virtual SellerOrder SellerOrder { get; set; } = null!;
}
