using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class Recommendation
{
    public int RecommendationID { get; set; }

    public DateTime? CreatedAt { get; set; }
    public string? RecommendationReason { get; set; }

    public int UserID { get; set; }
    public int? ChildID { get; set; }

    public User User { get; set; } = null!;
    public ChildProfile? ChildProfile { get; set; }

    public ICollection<RecommendationItem> RecommendationItems { get; set; } = new List<RecommendationItem>();
}
