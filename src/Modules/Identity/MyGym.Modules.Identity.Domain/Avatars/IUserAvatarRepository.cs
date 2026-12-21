using MyGym.SharedKernel;

namespace MyGym.Modules.Identity.Domain.Avatars;

public interface IUserAvatarRepository
{
    /// <summary>The user's uploaded photo without its bytes, or null when there is none.</summary>
    Task<AvatarMetadata?> GetMetadataByUserAsync(UserId userId, CancellationToken ct);

    /// <summary>The photo with its bytes, or null for an unknown or replaced id.</summary>
    Task<UserAvatar?> GetByIdAsync(AvatarId id, CancellationToken ct);

    /// <summary>
    /// Makes <paramref name="avatar"/> the user's photo, replacing any earlier one. Commits on its
    /// own, outside the unit of work, and is safe against two uploads at once.
    /// </summary>
    Task ReplaceForUserAsync(UserAvatar avatar, CancellationToken ct);

    /// <summary>Removes the user's photo, if any. Commits on its own.</summary>
    Task DeleteByUserAsync(UserId userId, CancellationToken ct);
}
