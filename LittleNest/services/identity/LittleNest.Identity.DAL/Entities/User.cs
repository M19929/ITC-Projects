using System;
using System.Collections.Generic;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.DAL.Entities;

public class User
{
    public int UserID { get; set; }

    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public UserRole Role { get; set; }
    public DateTime? CreatedAt { get; set; }

    public ICollection<ChildProfile> ChildProfiles { get; set; } = new List<ChildProfile>();
    public Seller? Seller { get; set; }
    public ICollection<Address> Addresses { get; set; } = new List<Address>();
    public Cart? Cart { get; set; }
    public ICollection<Order> Orders { get; set; } = new List<Order>();
    public Wishlist? Wishlist { get; set; }
    public ICollection<Review> Reviews { get; set; } = new List<Review>();
    public ICollection<ProductComparison> ProductComparisons { get; set; } = new List<ProductComparison>();
    public ICollection<AIConversation> AIConversations { get; set; } = new List<AIConversation>();
    public ICollection<Recommendation> Recommendations { get; set; } = new List<Recommendation>();
}
