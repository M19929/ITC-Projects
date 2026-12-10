using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class Review
{
    public int ReviewID { get; set; }

    public int Rating { get; set; }
    public string? Comment { get; set; }
    public DateTime? CreatedAt { get; set; }

    public int UserID { get; set; }
    public int ProductID { get; set; }

    public User User { get; set; } = null!;
    public Product Product { get; set; } = null!;
}
