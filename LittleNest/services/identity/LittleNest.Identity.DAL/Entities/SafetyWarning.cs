using System;
using System.Collections.Generic;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.DAL.Entities;

public class SafetyWarning
{
    public int WarningID { get; set; }

    public string? WarningText { get; set; }
    public Severity? Severity { get; set; }

    public int AssessmentID { get; set; }

    public ProductSafetyAssessment ProductSafetyAssessment { get; set; } = null!;
}
