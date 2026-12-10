using System;
using System.Collections.Generic;

namespace LittleNest.Commerce.DAL.Entities;

public partial class Aimessage
{
    public int MessageId { get; set; }

    public int ConversationId { get; set; }

    public string SenderType { get; set; } = null!;

    public string MessageText { get; set; } = null!;

    public DateTime? SentAt { get; set; }

    public virtual Aiconversation Conversation { get; set; } = null!;
}
