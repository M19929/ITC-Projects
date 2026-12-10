using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class AIConversationConfiguration : IEntityTypeConfiguration<AIConversation>
{
    public void Configure(EntityTypeBuilder<AIConversation> builder)
    {
        builder.ToTable("AIConversations");
        builder.HasKey(e => e.ConversationID);

        builder.Property(e => e.ConversationTitle).HasMaxLength(200);

        builder.HasOne(e => e.User).WithMany(p => p.AIConversations).HasForeignKey(e => e.UserID).IsRequired().OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.ChildProfile).WithMany(p => p.AIConversations).HasForeignKey(e => e.ChildID).IsRequired(false).OnDelete(DeleteBehavior.Restrict);
    }
}
