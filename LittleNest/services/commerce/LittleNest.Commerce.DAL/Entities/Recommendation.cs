using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class Recommendation
{
    public int RecommendationId { get; set; }

    public int UserId { get; set; }

    public int? ChildId { get; set; }

    public DateTime? CreatedAt { get; set; }

    public string? RecommendationReason { get; set; }

    public virtual ChildProfile? Child { get; set; }

    public virtual ICollection<RecommendationProduct> RecommendationProducts { get; set; } = new List<RecommendationProduct>();

    public virtual User User { get; set; } = null!;
}
