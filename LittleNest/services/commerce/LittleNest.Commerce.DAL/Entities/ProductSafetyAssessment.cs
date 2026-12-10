using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class ProductSafetyAssessment
{
    public int AssessmentId { get; set; }

    public int ProductId { get; set; }

    public DateTime? AssessedAt { get; set; }

    public string? SafetyStatus { get; set; }

    public string? AssessmentResult { get; set; }

    public string? SourceReference { get; set; }

    public string? ModelVersion { get; set; }

    public virtual Product Product { get; set; } = null!;

    public virtual ICollection<SafetyWarning> SafetyWarnings { get; set; } = new List<SafetyWarning>();
}
