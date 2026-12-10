using System;
using System.Collections.Generic;

namespace LittleNest.Identity.DAL.Entities;

public class AIConversation
{
    public int ConversationID { get; set; }

    public DateTime? StartedAt { get; set; }
    public string? ConversationTitle { get; set; }

    public int UserID { get; set; }
    public int? ChildID { get; set; }

    public User User { get; set; } = null!;
    public ChildProfile? ChildProfile { get; set; }

    public ICollection<AIMessage> AIMessages { get; set; } = new List<AIMessage>();
}
