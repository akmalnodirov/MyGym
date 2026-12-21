using MyGym.SharedKernel;

namespace MyGym.Modules.Identity.Domain.Avatars;

/// <summary>
/// A user's uploaded profile photo. Kept apart from <see cref="AppUser"/> so that loading a user
/// never reads image bytes. Every upload is a new avatar with a new id, which is what lets the
/// photo's address be cached for good.
/// </summary>
public sealed class UserAvatar : Entity<AvatarId>
{
    private UserAvatar(
        AvatarId id, UserId userId, byte[] content, int widthPx, int heightPx, DateTimeOffset createdAt)
        : base(id)
    {
        UserId = userId;
        Content = content;
        ContentType = JpegAvatarImage.ContentType;
        SizeBytes = content.Length;
        WidthPx = widthPx;
        HeightPx = heightPx;
        CreatedAt = createdAt;
    }

    public UserId UserId { get; private set; }
    public byte[] Content { get; private set; }
    public string ContentType { get; private set; }
    public int SizeBytes { get; private set; }
    public int WidthPx { get; private set; }
    public int HeightPx { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }

    public static UserAvatar Create(UserId userId, JpegAvatarImage image, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(image);
        return new UserAvatar(AvatarId.New(), userId, image.Content, image.WidthPx, image.HeightPx, now);
    }
}
