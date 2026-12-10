using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class Aiconversation
{
    public int ConversationId { get; set; }

    public int UserId { get; set; }

    public int? ChildId { get; set; }

    public DateTime? StartedAt { get; set; }

    public string? ConversationTitle { get; set; }

    public virtual ICollection<Aimessage> Aimessages { get; set; } = new List<Aimessage>();

    public virtual ChildProfile? Child { get; set; }

    public virtual User User { get; set; } = null!;
}
