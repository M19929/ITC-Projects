using System;
using System.Collections.Generic;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.DAL.Entities;

public class ProductSuitabilityAssessment
{
    public int SuitabilityID { get; set; }

    public DateTime? AssessmentDate { get; set; }
    public SuitabilityStatus? SuitabilityStatus { get; set; }
    public string? Explanation { get; set; }

    public int ProductID { get; set; }
    public int ChildID { get; set; }

    public Product Product { get; set; } = null!;
    public ChildProfile ChildProfile { get; set; } = null!;
}
