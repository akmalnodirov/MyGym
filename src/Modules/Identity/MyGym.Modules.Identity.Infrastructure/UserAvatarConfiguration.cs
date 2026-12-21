using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using MyGym.Modules.Identity.Domain;
using MyGym.Modules.Identity.Domain.Avatars;

namespace MyGym.Modules.Identity.Infrastructure;

internal sealed class UserAvatarConfiguration : IEntityTypeConfiguration<UserAvatar>
{
    public const string Table = "avatars";

    public void Configure(EntityTypeBuilder<UserAvatar> builder)
    {
        builder.ToTable(Table);
        builder.HasKey(a => a.Id);
        builder.Property(a => a.Id).ValueGeneratedNever();
        builder.Property(a => a.Content).IsRequired();
        builder.Property(a => a.ContentType).HasMaxLength(32).IsRequired();

        // One photo per user, and it goes with the account: the same schema, so a real foreign key
        // can cascade, unlike Training's data across the module boundary.
        builder.HasIndex(a => a.UserId).IsUnique();
        builder.HasOne<AppUser>()
            .WithMany()
            .HasForeignKey(a => a.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
