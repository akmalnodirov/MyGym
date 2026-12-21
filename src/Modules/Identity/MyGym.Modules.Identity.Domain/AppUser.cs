using MyGym.Modules.Identity.Contracts;
using MyGym.SharedKernel;

namespace MyGym.Modules.Identity.Domain;

public sealed class AppUser : AggregateRoot<UserId>
{
    public const int TelegramPhotoUrlMaxLength = 512;

    private AppUser(
        UserId id,
        long telegramUserId,
        string firstName,
        string? username,
        string? languageCode,
        DateTimeOffset createdAt) : base(id)
    {
        TelegramUserId = telegramUserId;
        FirstName = firstName;
        Username = username;
        LanguageCode = languageCode;
        Profile = AthleteProfile.Default;
        AppLanguage = AppLanguage.Uzbek;
        CreatedAt = createdAt;
        LastSeenAt = createdAt;
    }

    public long TelegramUserId { get; private set; }
    public string FirstName { get; private set; }
    public string? Username { get; private set; }
    public string? LanguageCode { get; private set; }
    public AthleteProfile Profile { get; private set; }
    public AppLanguage AppLanguage { get; private set; }

    /// <summary>
    /// The Telegram profile photo's address as the latest sign-in reported it, or null when the user
    /// hides their photo. Kept on the server so others can see it once the app shows other people.
    /// </summary>
    public string? TelegramPhotoUrl { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset LastSeenAt { get; private set; }

    public static Result<AppUser> Register(
        long telegramUserId,
        string firstName,
        string? username,
        string? languageCode,
        DateTimeOffset now,
        string? telegramPhotoUrl = null)
    {
        if (telegramUserId <= 0)
            return Result<AppUser>.Failure(new Error(
                IdentityErrors.TelegramIdInvalid, "Telegram user id must be positive."));

        var trimmed = firstName?.Trim() ?? string.Empty;
        if (trimmed.Length == 0)
            return Result<AppUser>.Failure(new Error(
                IdentityErrors.FirstNameRequired, "A first name is required."));

        var user = new AppUser(UserId.New(), telegramUserId, trimmed, username, languageCode, now);
        user.SyncTelegramPhoto(telegramPhotoUrl);
        user.Raise(new AppUserRegistered(user.Id, telegramUserId, now));
        return Result<AppUser>.Success(user);
    }

    public Result UpdateProfile(AthleteProfile profile)
    {
        Profile = profile;
        return Result.Success();
    }

    public Result ChangeAppLanguage(AppLanguage language)
    {
        if (!Enum.IsDefined(language))
            return Result.Failure(new Error(IdentityErrors.AppLanguageInvalid, "Unknown app language."));

        AppLanguage = language;
        return Result.Success();
    }

    /// <summary>
    /// Records the photo address from a sign-in. Anything but an absolute https URL within
    /// <see cref="TelegramPhotoUrlMaxLength"/> characters is treated as no photo: the value is shown
    /// in an image tag, so a relative or script URL must never be stored.
    /// </summary>
    public void SyncTelegramPhoto(string? photoUrl)
    {
        TelegramPhotoUrl = photoUrl is { Length: > 0 and <= TelegramPhotoUrlMaxLength }
            && Uri.TryCreate(photoUrl, UriKind.Absolute, out var uri)
            && uri.Scheme == Uri.UriSchemeHttps
                ? photoUrl
                : null;
    }

    public void TouchLastSeen(DateTimeOffset now)
    {
        if (now > LastSeenAt)
            LastSeenAt = now;
    }
}
