using System;
using System.Collections.Generic;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.DAL.Entities;

public class AIMessage
{
    public int MessageID { get; set; }

    public SenderType SenderType { get; set; }
    public string MessageText { get; set; } = string.Empty;
    public DateTime? SentAt { get; set; }

    public int ConversationID { get; set; }

    public AIConversation AIConversation { get; set; } = null!;
}
