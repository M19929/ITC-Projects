using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class WishlistItem
{
    public int WishlistId { get; set; }

    public int ProductId { get; set; }

    public DateTime? AddedAt { get; set; }

    public virtual Product Product { get; set; } = null!;

    public virtual Wishlist Wishlist { get; set; } = null!;
}
