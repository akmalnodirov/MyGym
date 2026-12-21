using MyGym.Modules.Identity.Domain;
using MyGym.Modules.Identity.Domain.Avatars;
using MyGym.SharedKernel;

namespace MyGym.Modules.Identity.Application;

public sealed record ProfileResponse(
    Guid Id,
    string FirstName,
    string? Username,
    string? LanguageCode,
    int? BirthYear,
    decimal? Bodyweight,
    WeightUnit PreferredUnit,
    decimal LoadingIncrement,
    ExperienceLevel ExperienceLevel,
    int? AvailableDaysPerWeek,
    int? SessionMinutes,
    string TimeZoneId,
    AppLanguage AppLanguage,
    AvatarResponse? Avatar)
{
    /// <param name="upload">The user's uploaded photo, read without its bytes; null when none.</param>
    public static ProfileResponse From(AppUser user, AvatarMetadata? upload) => new(
        user.Id.Value, user.FirstName, user.Username, user.LanguageCode,
        user.Profile.BirthYear, user.Profile.Bodyweight?.Value, user.Profile.PreferredUnit,
        user.Profile.LoadingIncrement.Value, user.Profile.ExperienceLevel,
        user.Profile.AvailableDaysPerWeek, user.Profile.SessionMinutes, user.Profile.TimeZoneId,
        user.AppLanguage, AvatarResponse.From(user, upload));
}

public sealed record GetProfileQuery(UserId UserId);

public sealed class GetProfileQueryHandler(IAppUserRepository users, IUserAvatarRepository avatars)
    : IQueryHandler<GetProfileQuery, ProfileResponse>
{
    public async Task<Result<ProfileResponse>> HandleAsync(GetProfileQuery query, CancellationToken ct)
    {
        var user = await users.GetByIdAsync(query.UserId, ct);
        if (user is null)
            return Result<ProfileResponse>.Failure(new Error(IdentityErrors.UserNotFound, "User not found."));

        var upload = await avatars.GetMetadataByUserAsync(user.Id, ct);
        return Result<ProfileResponse>.Success(ProfileResponse.From(user, upload));
    }
}

public sealed record UpdateProfileCommand(
    UserId UserId,
    int? BirthYear,
    decimal? Bodyweight,
    WeightUnit PreferredUnit,
    decimal LoadingIncrement,
    ExperienceLevel ExperienceLevel,
    int? AvailableDaysPerWeek,
    int? SessionMinutes,
    string TimeZoneId);

public sealed class UpdateProfileCommandHandler(
    IAppUserRepository users, IUserAvatarRepository avatars, IIdentityUnitOfWork unitOfWork)
    : ICommandHandler<UpdateProfileCommand, ProfileResponse>
{
    public async Task<Result<ProfileResponse>> HandleAsync(UpdateProfileCommand command, CancellationToken ct)
    {
        var user = await users.GetByIdAsync(command.UserId, ct);
        if (user is null)
            return Result<ProfileResponse>.Failure(new Error(IdentityErrors.UserNotFound, "User not found."));

        Weight? bodyweight = null;
        if (command.Bodyweight is { } value)
        {
            var created = Weight.Create(value, command.PreferredUnit);
            if (created.IsFailure)
                return Result<ProfileResponse>.Failure(created.Error);

            bodyweight = created.Value;
        }

        var increment = WeightIncrement.Create(command.LoadingIncrement, command.PreferredUnit);
        if (increment.IsFailure)
            return Result<ProfileResponse>.Failure(increment.Error);

        var profile = AthleteProfile.Create(
            command.BirthYear, bodyweight, command.PreferredUnit, increment.Value,
            command.ExperienceLevel, command.AvailableDaysPerWeek, command.SessionMinutes,
            command.TimeZoneId);

        if (profile.IsFailure)
            return Result<ProfileResponse>.Failure(profile.Error);

        user.UpdateProfile(profile.Value);
        await unitOfWork.SaveChangesAsync(ct);

        // The client writes this response straight into its profile cache, so it must carry the
        // avatar too, or a save would make the photo vanish.
        var upload = await avatars.GetMetadataByUserAsync(user.Id, ct);
        return Result<ProfileResponse>.Success(ProfileResponse.From(user, upload));
    }
}

public sealed record SetAppLanguageCommand(UserId UserId, AppLanguage AppLanguage);

/// <summary>
/// Sets the app's language on its own, apart from <see cref="UpdateProfileCommand"/>: the Mini App
/// applies a language the moment it is tapped, while profile edits wait for Save.
/// </summary>
public sealed class SetAppLanguageCommandHandler(
    IAppUserRepository users, IUserAvatarRepository avatars, IIdentityUnitOfWork unitOfWork)
    : ICommandHandler<SetAppLanguageCommand, ProfileResponse>
{
    public async Task<Result<ProfileResponse>> HandleAsync(SetAppLanguageCommand command, CancellationToken ct)
    {
        var user = await users.GetByIdAsync(command.UserId, ct);
        if (user is null)
            return Result<ProfileResponse>.Failure(new Error(IdentityErrors.UserNotFound, "User not found."));

        var changed = user.ChangeAppLanguage(command.AppLanguage);
        if (changed.IsFailure)
            return Result<ProfileResponse>.Failure(changed.Error);

        await unitOfWork.SaveChangesAsync(ct);

        var upload = await avatars.GetMetadataByUserAsync(user.Id, ct);
        return Result<ProfileResponse>.Success(ProfileResponse.From(user, upload));
    }
}
