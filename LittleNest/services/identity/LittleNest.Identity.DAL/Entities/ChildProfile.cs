using System;
using System.Collections.Generic;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.DAL.Entities;

public class ChildProfile
{
    public int ChildID { get; set; }

    public string ChildName { get; set; } = string.Empty;
    public DateTime DateOfBirth { get; set; }
    public Gender? Gender { get; set; }
    public string? Interests { get; set; }

    public int UserID { get; set; }

    public User User { get; set; } = null!;

    public ICollection<AIConversation> AIConversations { get; set; } = new List<AIConversation>();
    public ICollection<Recommendation> Recommendations { get; set; } = new List<Recommendation>();
    public ICollection<ProductSuitabilityAssessment> ProductSuitabilityAssessments { get; set; } = new List<ProductSuitabilityAssessment>();
}
