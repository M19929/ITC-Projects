using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class Wishlist
{
    public int WishlistID { get; set; }

    public DateTime? CreatedAt { get; set; }

    public int UserID { get; set; }

    public User User { get; set; } = null!;

    public ICollection<WishlistItem> WishlistItems { get; set; } = new List<WishlistItem>();
}
