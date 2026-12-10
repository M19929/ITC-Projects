using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class ProductSuitabilityAssessment
{
    public int SuitabilityId { get; set; }

    public int ProductId { get; set; }

    public int ChildId { get; set; }

    public DateTime? AssessmentDate { get; set; }

    public string? SuitabilityStatus { get; set; }

    public string? Explanation { get; set; }

    public virtual ChildProfile Child { get; set; } = null!;

    public virtual Product Product { get; set; } = null!;
}
