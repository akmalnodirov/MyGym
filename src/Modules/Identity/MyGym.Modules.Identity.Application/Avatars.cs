using MyGym.Modules.Identity.Domain;
using MyGym.Modules.Identity.Domain.Avatars;
using MyGym.SharedKernel;

namespace MyGym.Modules.Identity.Application;

/// <summary>Where the photo a profile shows comes from.</summary>
public enum AvatarSource
{
    Uploaded = 1,
    Telegram = 2
}

/// <summary>An uploaded photo as a file reference (API conventions FILE-03).</summary>
public sealed record AvatarUploadResponse(Guid Id, string Url, string FileName, string ContentType, int SizeBytes);

/// <summary>
/// The photo to show: the uploaded one, else the Telegram one. <see cref="Upload"/> is set only for
/// an uploaded photo.
/// </summary>
public sealed record AvatarResponse(AvatarSource Source, string Url, AvatarUploadResponse? Upload)
{
    public const string FileName = "avatar.jpg";

    /// <summary>Where <c>GET /api/avatars/{avatarId}</c> serves an uploaded photo.</summary>
    public static string UrlFor(AvatarId id) => $"/api/avatars/{id.Value}";

    /// <summary>Null when the user has neither an uploaded photo nor a Telegram one.</summary>
    public static AvatarResponse? From(AppUser user, AvatarMetadata? upload)
    {
        ArgumentNullException.ThrowIfNull(user);

        if (upload is not null)
        {
            var url = UrlFor(upload.Id);
            return new AvatarResponse(
                AvatarSource.Uploaded,
                url,
                new AvatarUploadResponse(upload.Id.Value, url, FileName, upload.ContentType, upload.SizeBytes));
        }

        return user.TelegramPhotoUrl is { } telegramUrl
            ? new AvatarResponse(AvatarSource.Telegram, telegramUrl, null)
            : null;
    }
}

public sealed record UploadAvatarCommand(UserId UserId, byte[] Content);

public sealed class UploadAvatarCommandHandler(
    IAppUserRepository users, IUserAvatarRepository avatars, TimeProvider timeProvider)
    : ICommandHandler<UploadAvatarCommand, ProfileResponse>
{
    public async Task<Result<ProfileResponse>> HandleAsync(UploadAvatarCommand command, CancellationToken ct)
    {
        var user = await users.GetByIdAsync(command.UserId, ct);
        if (user is null)
            return Result<ProfileResponse>.Failure(new Error(IdentityErrors.UserNotFound, "User not found."));

        var image = JpegAvatarImage.Read(command.Content);
        if (image.IsFailure)
            return Result<ProfileResponse>.Failure(image.Error);

        var avatar = UserAvatar.Create(user.Id, image.Value, timeProvider.GetUtcNow());
        await avatars.ReplaceForUserAsync(avatar, ct);

        var metadata = new AvatarMetadata(avatar.Id, avatar.ContentType, avatar.SizeBytes);
        return Result<ProfileResponse>.Success(ProfileResponse.From(user, metadata));
    }
}

public sealed record RemoveAvatarCommand(UserId UserId);

/// <summary>Removing a photo that is not there is not an error: the outcome is the same.</summary>
public sealed class RemoveAvatarCommandHandler(IAppUserRepository users, IUserAvatarRepository avatars)
    : ICommandHandler<RemoveAvatarCommand, ProfileResponse>
{
    public async Task<Result<ProfileResponse>> HandleAsync(RemoveAvatarCommand command, CancellationToken ct)
    {
        var user = await users.GetByIdAsync(command.UserId, ct);
        if (user is null)
            return Result<ProfileResponse>.Failure(new Error(IdentityErrors.UserNotFound, "User not found."));

        await avatars.DeleteByUserAsync(user.Id, ct);
        return Result<ProfileResponse>.Success(ProfileResponse.From(user, upload: null));
    }
}

public sealed record GetAvatarImageQuery(AvatarId AvatarId);

public sealed record AvatarImageResponse(byte[] Content, string ContentType);

public sealed class GetAvatarImageQueryHandler(IUserAvatarRepository avatars)
    : IQueryHandler<GetAvatarImageQuery, AvatarImageResponse>
{
    public async Task<Result<AvatarImageResponse>> HandleAsync(GetAvatarImageQuery query, CancellationToken ct)
    {
        var avatar = await avatars.GetByIdAsync(query.AvatarId, ct);
        return avatar is null
            ? Result<AvatarImageResponse>.Failure(new Error(IdentityErrors.AvatarNotFound, "Avatar not found."))
            : Result<AvatarImageResponse>.Success(new AvatarImageResponse(avatar.Content, avatar.ContentType));
    }
}
