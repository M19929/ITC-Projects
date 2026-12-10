using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class ChildProfile
{
    public int ChildId { get; set; }

    public int UserId { get; set; }

    public string ChildName { get; set; } = null!;

    public DateOnly DateOfBirth { get; set; }

    public string? Gender { get; set; }

    public string? Interests { get; set; }

    public virtual ICollection<Aiconversation> Aiconversations { get; set; } = new List<Aiconversation>();

    public virtual ICollection<ProductSuitabilityAssessment> ProductSuitabilityAssessments { get; set; } = new List<ProductSuitabilityAssessment>();

    public virtual ICollection<Recommendation> Recommendations { get; set; } = new List<Recommendation>();

    public virtual User User { get; set; } = null!;
}
