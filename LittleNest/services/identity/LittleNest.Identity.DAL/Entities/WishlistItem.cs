using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class WishlistItem
{
    public int WishlistID { get; set; }
    public int ProductID { get; set; }

    public DateTime? AddedAt { get; set; }

    public Wishlist Wishlist { get; set; } = null!;
    public Product Product { get; set; } = null!;
}
