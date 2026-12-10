using System;
using System.Collections.Generic;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.DAL.Entities;

public class Order
{
    public int OrderID { get; set; }

    public DateTime? OrderDate { get; set; }
    public decimal TotalAmount { get; set; }
    public OrderStatus OrderStatus { get; set; }

    public int UserID { get; set; }
    public int AddressID { get; set; }

    public User User { get; set; } = null!;
    public Address Address { get; set; } = null!;

    public ICollection<SellerOrder> SellerOrders { get; set; } = new List<SellerOrder>();
    public ICollection<Payment> Payments { get; set; } = new List<Payment>();
}
