using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LittleNest.Identity.DAL.Configurations;

public class AIMessageConfiguration : IEntityTypeConfiguration<AIMessage>
{
    public void Configure(EntityTypeBuilder<AIMessage> builder)
    {
        builder.ToTable("AIMessages");
        builder.HasKey(e => e.MessageID);

        builder.Property(e => e.SenderType).HasConversion<string>().HasMaxLength(30);
        builder.Property(e => e.MessageText).IsRequired();

        builder.HasOne(e => e.AIConversation).WithMany(p => p.AIMessages).HasForeignKey(e => e.ConversationID).IsRequired().OnDelete(DeleteBehavior.Cascade);
    }
}
