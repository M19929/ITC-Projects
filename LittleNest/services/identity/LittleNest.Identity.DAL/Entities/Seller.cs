using System;
using System.Collections.Generic;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.DAL.Entities;

public class Seller
{
    public int SellerID { get; set; }

    public string StoreName { get; set; } = string.Empty;
    public string? StoreDescription { get; set; }
    public ApprovalStatus? ApprovalStatus { get; set; }
    public DateTime? CreatedAt { get; set; }

    public int UserID { get; set; }

    public User User { get; set; } = null!;

    public ICollection<Product> Products { get; set; } = new List<Product>();
    public ICollection<SellerOrder> SellerOrders { get; set; } = new List<SellerOrder>();
}
