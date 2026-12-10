using System;
using System.Collections.Generic;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.DAL.Entities;

public class ProductSafetyAssessment
{
    public int AssessmentID { get; set; }

    public DateTime? AssessedAt { get; set; }
    public SafetyStatus? SafetyStatus { get; set; }
    public string? AssessmentResult { get; set; }
    public string? SourceReference { get; set; }
    public string? ModelVersion { get; set; }

    public int ProductID { get; set; }

    public Product Product { get; set; } = null!;

    public ICollection<SafetyWarning> SafetyWarnings { get; set; } = new List<SafetyWarning>();
}
