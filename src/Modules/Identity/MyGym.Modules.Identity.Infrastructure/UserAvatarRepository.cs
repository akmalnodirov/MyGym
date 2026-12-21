using Microsoft.EntityFrameworkCore;
using MyGym.Modules.Identity.Domain.Avatars;
using MyGym.SharedKernel;

namespace MyGym.Modules.Identity.Infrastructure;

internal sealed class UserAvatarRepository(IdentityDbContext context) : IUserAvatarRepository
{
    public Task<AvatarMetadata?> GetMetadataByUserAsync(UserId userId, CancellationToken ct) =>
        context.Avatars
            .Where(a => a.UserId == userId)
            .Select(a => new AvatarMetadata(a.Id, a.ContentType, a.SizeBytes))
            .SingleOrDefaultAsync(ct);

    public Task<UserAvatar?> GetByIdAsync(AvatarId id, CancellationToken ct) =>
        context.Avatars.AsNoTracking().SingleOrDefaultAsync(a => a.Id == id, ct);

    // One statement, so a replace is atomic and two uploads at once cannot both insert: the later
    // one simply overwrites the earlier. The new id is what retires the old photo's address.
    public async Task ReplaceForUserAsync(UserAvatar avatar, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(avatar);

        await context.Database.ExecuteSqlInterpolatedAsync(
            $"""
            INSERT INTO identity.avatars (id, user_id, content, content_type, size_bytes, width_px, height_px, created_at)
            VALUES ({avatar.Id.Value}, {avatar.UserId.Value}, {avatar.Content}, {avatar.ContentType},
                    {avatar.SizeBytes}, {avatar.WidthPx}, {avatar.HeightPx}, {avatar.CreatedAt})
            ON CONFLICT (user_id) DO UPDATE SET
                id = EXCLUDED.id,
                content = EXCLUDED.content,
                content_type = EXCLUDED.content_type,
                size_bytes = EXCLUDED.size_bytes,
                width_px = EXCLUDED.width_px,
                height_px = EXCLUDED.height_px,
                created_at = EXCLUDED.created_at
            """,
            ct);
    }

    public Task DeleteByUserAsync(UserId userId, CancellationToken ct) =>
        context.Avatars.Where(a => a.UserId == userId).ExecuteDeleteAsync(ct);
}
