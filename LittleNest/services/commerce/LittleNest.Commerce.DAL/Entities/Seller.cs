using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class Seller
{
    public int SellerId { get; set; }

    public int UserId { get; set; }

    public string StoreName { get; set; } = null!;

    public string? StoreDescription { get; set; }

    public string? ApprovalStatus { get; set; }

    public DateTime? CreatedAt { get; set; }

    public virtual ICollection<Product> Products { get; set; } = new List<Product>();

    public virtual ICollection<SellerOrder> SellerOrders { get; set; } = new List<SellerOrder>();

    public virtual User User { get; set; } = null!;
}
