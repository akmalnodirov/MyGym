using Microsoft.EntityFrameworkCore;
using MyGym.Modules.Identity.Domain;
using MyGym.Modules.Identity.Domain.Avatars;
using MyGym.Modules.Identity.Domain.Tests;
using MyGym.Modules.Identity.Infrastructure;
using MyGym.SharedKernel;
using Shouldly;

namespace MyGym.IntegrationTests;

[Collection(nameof(PostgresCollection))]
public class IdentityPersistenceTests(PostgresFixture fixture)
{
    private static readonly DateTimeOffset Now = new(2026, 11, 21, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task A_user_round_trips_with_a_fully_populated_profile()
    {
        var user = AppUser.Register(Random.Shared.NextInt64(1, long.MaxValue), "Akmal", "akmal", "uz", Now).Value;
        user.UpdateProfile(AthleteProfile.Create(
            1996, Weight.Kg(74.5m), WeightUnit.Kilograms, WeightIncrement.DefaultKg,
            ExperienceLevel.Intermediate, 3, 90, "Asia/Tashkent").Value);

        await using (var write = fixture.CreateIdentityContext())
        {
            write.Users.Add(user);
            await write.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        await using var read = fixture.CreateIdentityContext();
        var loaded = await read.Users.AsNoTracking()
            .SingleAsync(u => u.Id == user.Id, TestContext.Current.CancellationToken);

        loaded.FirstName.ShouldBe("Akmal");
        loaded.LanguageCode.ShouldBe("uz");
        loaded.Profile.BirthYear.ShouldBe(1996);
        loaded.Profile.Bodyweight!.Value.ShouldBe(74.5m);
        loaded.Profile.LoadingIncrement.Value.ShouldBe(2.5m);
        loaded.Profile.ExperienceLevel.ShouldBe(ExperienceLevel.Intermediate);
        loaded.Profile.AvailableDaysPerWeek.ShouldBe(3);
        loaded.Profile.TimeZoneId.ShouldBe("Asia/Tashkent");
    }

    [Fact]
    public async Task A_telegram_account_can_only_be_linked_once()
    {
        var telegramId = Random.Shared.NextInt64(1, long.MaxValue);

        await using var context = fixture.CreateIdentityContext();
        context.Users.Add(AppUser.Register(telegramId, "First", null, null, Now).Value);
        await context.SaveChangesAsync(TestContext.Current.CancellationToken);

        context.Users.Add(AppUser.Register(telegramId, "Second", null, null, Now).Value);

        var exception = await Should.ThrowAsync<DbUpdateException>(() => context.SaveChangesAsync());
        exception.InnerException!.Message.ShouldContain("telegram_user_id");
    }

    [Fact]
    public async Task A_user_can_be_looked_up_by_telegram_id()
    {
        var telegramId = Random.Shared.NextInt64(1, long.MaxValue);
        var user = AppUser.Register(telegramId, "Akmal", null, "uz", Now).Value;

        await using (var write = fixture.CreateIdentityContext())
        {
            write.Users.Add(user);
            await write.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        await using var read = fixture.CreateIdentityContext();
        var found = await read.Users.SingleOrDefaultAsync(
            u => u.TelegramUserId == telegramId, TestContext.Current.CancellationToken);

        found!.Id.ShouldBe(user.Id);
    }

    [Fact]
    public async Task An_avatar_round_trips_and_its_metadata_reads_without_content()
    {
        var user = await SaveUserAsync();
        var avatar = NewAvatar(user.Id);

        await using (var write = fixture.CreateIdentityContext())
            await new UserAvatarRepository(write).ReplaceForUserAsync(avatar, TestContext.Current.CancellationToken);

        await using var read = fixture.CreateIdentityContext();
        var repository = new UserAvatarRepository(read);
        var metadata = await repository.GetMetadataByUserAsync(user.Id, TestContext.Current.CancellationToken);
        metadata.ShouldBe(new AvatarMetadata(avatar.Id, "image/jpeg", avatar.SizeBytes));

        var loaded = await repository.GetByIdAsync(avatar.Id, TestContext.Current.CancellationToken);
        loaded!.Content.ShouldBe(avatar.Content);
        loaded.UserId.ShouldBe(user.Id);
    }

    [Fact]
    public async Task Replacing_an_avatar_removes_the_old_one()
    {
        var user = await SaveUserAsync();
        var first = NewAvatar(user.Id);
        var second = NewAvatar(user.Id);

        await using (var write = fixture.CreateIdentityContext())
        {
            var repository = new UserAvatarRepository(write);
            await repository.ReplaceForUserAsync(first, TestContext.Current.CancellationToken);
            await repository.ReplaceForUserAsync(second, TestContext.Current.CancellationToken);
        }

        await using var read = fixture.CreateIdentityContext();
        (await new UserAvatarRepository(read).GetByIdAsync(first.Id, TestContext.Current.CancellationToken)).ShouldBeNull();
        (await read.Set<UserAvatar>().CountAsync(a => a.UserId == user.Id, TestContext.Current.CancellationToken)).ShouldBe(1);
    }

    [Fact]
    public async Task Two_simultaneous_replaces_leave_one_avatar_and_no_error()
    {
        var user = await SaveUserAsync();
        await using var one = fixture.CreateIdentityContext();
        await using var two = fixture.CreateIdentityContext();

        await Task.WhenAll(
            new UserAvatarRepository(one).ReplaceForUserAsync(NewAvatar(user.Id), TestContext.Current.CancellationToken),
            new UserAvatarRepository(two).ReplaceForUserAsync(NewAvatar(user.Id), TestContext.Current.CancellationToken));

        await using var read = fixture.CreateIdentityContext();
        (await read.Set<UserAvatar>().CountAsync(a => a.UserId == user.Id, TestContext.Current.CancellationToken)).ShouldBe(1);
    }

    [Fact]
    public async Task Deleting_a_user_deletes_their_avatar()
    {
        var user = await SaveUserAsync();
        var avatar = NewAvatar(user.Id);
        await using (var write = fixture.CreateIdentityContext())
            await new UserAvatarRepository(write).ReplaceForUserAsync(avatar, TestContext.Current.CancellationToken);

        await using (var delete = fixture.CreateIdentityContext())
        {
            delete.Users.Remove(await delete.Users.SingleAsync(u => u.Id == user.Id, TestContext.Current.CancellationToken));
            await delete.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        await using var read = fixture.CreateIdentityContext();
        (await new UserAvatarRepository(read).GetByIdAsync(avatar.Id, TestContext.Current.CancellationToken)).ShouldBeNull();
    }

    [Fact]
    public async Task Deleting_an_avatar_leaves_none()
    {
        var user = await SaveUserAsync();
        await using (var write = fixture.CreateIdentityContext())
        {
            var repository = new UserAvatarRepository(write);
            await repository.ReplaceForUserAsync(NewAvatar(user.Id), TestContext.Current.CancellationToken);
            await repository.DeleteByUserAsync(user.Id, TestContext.Current.CancellationToken);
        }

        await using var read = fixture.CreateIdentityContext();
        (await new UserAvatarRepository(read).GetMetadataByUserAsync(user.Id, TestContext.Current.CancellationToken)).ShouldBeNull();
    }

    [Fact]
    public async Task The_telegram_photo_url_round_trips()
    {
        var user = await SaveUserAsync("https://t.me/i/userpic/320/abc.jpg");

        await using var read = fixture.CreateIdentityContext();
        var loaded = await read.Users.AsNoTracking().SingleAsync(u => u.Id == user.Id, TestContext.Current.CancellationToken);
        loaded.TelegramPhotoUrl.ShouldBe("https://t.me/i/userpic/320/abc.jpg");
    }

    private async Task<AppUser> SaveUserAsync(string? photoUrl = null)
    {
        var user = AppUser.Register(Random.Shared.NextInt64(1, long.MaxValue), "Akmal", null, "uz", Now, photoUrl).Value;
        await using var write = fixture.CreateIdentityContext();
        write.Users.Add(user);
        await write.SaveChangesAsync(TestContext.Current.CancellationToken);
        return user;
    }

    private static UserAvatar NewAvatar(UserId userId) =>
        UserAvatar.Create(userId, JpegAvatarImage.Read(TestJpeg.Build()).Value, Now);
}
