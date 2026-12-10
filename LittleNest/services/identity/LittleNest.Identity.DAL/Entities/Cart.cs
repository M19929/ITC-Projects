using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class Cart
{
    public int CartID { get; set; }

    public DateTime? CreatedAt { get; set; }

    public int UserID { get; set; }

    public User User { get; set; } = null!;

    public ICollection<CartItem> CartItems { get; set; } = new List<CartItem>();
}
