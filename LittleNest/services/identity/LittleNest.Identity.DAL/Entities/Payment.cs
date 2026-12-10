using System;
using System.Collections.Generic;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.DAL.Entities;

public class Payment
{
    public int PaymentID { get; set; }

    public decimal Amount { get; set; }
    public PaymentMethod PaymentMethod { get; set; }
    public PaymentStatus PaymentStatus { get; set; }
    public string? TransactionReference { get; set; }
    public DateTime? PaymentDate { get; set; }

    public int OrderID { get; set; }

    public Order Order { get; set; } = null!;
}
