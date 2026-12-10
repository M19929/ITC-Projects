using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class SafetyWarning
{
    public int WarningId { get; set; }

    public int AssessmentId { get; set; }

    public string? WarningText { get; set; }

    public string? Severity { get; set; }

    public virtual ProductSafetyAssessment Assessment { get; set; } = null!;
}
