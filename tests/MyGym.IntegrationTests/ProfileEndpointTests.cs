using System.Net;
using System.Net.Http.Json;
using Shouldly;

namespace MyGym.IntegrationTests;

[Collection(nameof(PostgresCollection))]
public class ProfileEndpointTests(PostgresFixture postgres) : IAsyncLifetime
{
    private ApiFixture _api = null!;

    public ValueTask InitializeAsync()
    {
        _api = new ApiFixture(postgres);
        return ValueTask.CompletedTask;
    }

    public async ValueTask DisposeAsync() => await _api.DisposeAsync();

    [Fact]
    public async Task A_profile_can_be_updated_and_read_back()
    {
        var client = await _api.CreateAuthenticatedClientAsync(Random.Shared.NextInt64(1, long.MaxValue));

        var update = await client.PatchAsJsonAsync("/api/me", new
        {
            birthYear = 1996,
            bodyweight = 74.5m,
            preferredUnit = "Kilograms",
            loadingIncrement = 2.5m,
            experienceLevel = "Intermediate",
            availableDaysPerWeek = 3,
            sessionMinutes = 90,
            timeZoneId = "Asia/Tashkent"
        }, TestContext.Current.CancellationToken);

        update.StatusCode.ShouldBe(HttpStatusCode.OK);

        var profile = await client.GetFromJsonAsync<ProfilePayload>(
            "/api/me", TestContext.Current.CancellationToken);
        profile!.BirthYear.ShouldBe(1996);
        profile.Bodyweight.ShouldBe(74.5m);
        profile.AvailableDaysPerWeek.ShouldBe(3);
        profile.TimeZoneId.ShouldBe("Asia/Tashkent");
    }

    [Fact]
    public async Task An_invalid_profile_is_rejected_with_its_domain_error_code()
    {
        var client = await _api.CreateAuthenticatedClientAsync(Random.Shared.NextInt64(1, long.MaxValue));

        var response = await client.PatchAsJsonAsync("/api/me", new
        {
            birthYear = 1850,
            preferredUnit = "Kilograms",
            loadingIncrement = 2.5m,
            experienceLevel = "Beginner",
            timeZoneId = "UTC"
        }, TestContext.Current.CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.UnprocessableContent);
        var problem = await response.Content.ReadFromJsonAsync<ProblemPayload>(
            TestContext.Current.CancellationToken);
        problem!.ErrorCode.ShouldBe("profile.birth_year_out_of_bounds");
    }

    [Fact]
    public async Task A_new_user_reads_as_Uzbek()
    {
        var client = await _api.CreateAuthenticatedClientAsync(Random.Shared.NextInt64(1, long.MaxValue));

        var profile = await client.GetFromJsonAsync<ProfilePayload>("/api/me", TestContext.Current.CancellationToken);

        profile!.AppLanguage.ShouldBe("Uzbek");
    }

    [Fact]
    public async Task The_language_can_be_set_and_read_back()
    {
        var client = await _api.CreateAuthenticatedClientAsync(Random.Shared.NextInt64(1, long.MaxValue));

        var response = await client.PutAsJsonAsync(
            "/api/me/app-language", new { appLanguage = "Russian" }, TestContext.Current.CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<ProfilePayload>(TestContext.Current.CancellationToken);
        body!.AppLanguage.ShouldBe("Russian");
        var profile = await client.GetFromJsonAsync<ProfilePayload>("/api/me", TestContext.Current.CancellationToken);
        profile!.AppLanguage.ShouldBe("Russian");
    }

    [Fact]
    public async Task Saving_the_profile_does_not_change_the_language()
    {
        var client = await _api.CreateAuthenticatedClientAsync(Random.Shared.NextInt64(1, long.MaxValue));
        (await client.PutAsJsonAsync("/api/me/app-language", new { appLanguage = "English" },
            TestContext.Current.CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.OK);

        var update = await client.PatchAsJsonAsync("/api/me", new
        {
            preferredUnit = "Kilograms",
            loadingIncrement = 2.5m,
            experienceLevel = "Beginner",
            timeZoneId = "Asia/Tashkent"
        }, TestContext.Current.CancellationToken);

        update.StatusCode.ShouldBe(HttpStatusCode.OK);
        var profile = await client.GetFromJsonAsync<ProfilePayload>("/api/me", TestContext.Current.CancellationToken);
        profile!.AppLanguage.ShouldBe("English");
    }

    [Fact]
    public async Task An_undefined_language_number_is_rejected()
    {
        var client = await _api.CreateAuthenticatedClientAsync(Random.Shared.NextInt64(1, long.MaxValue));

        var response = await client.PutAsJsonAsync(
            "/api/me/app-language", new { appLanguage = 99 }, TestContext.Current.CancellationToken);

        // The host's [EnumDataType] validation answers first, exactly as for an out-of-range
        // preferredUnit; the domain's profile.app_language_invalid is the defence behind it.
        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var profile = await client.GetFromJsonAsync<ProfilePayload>("/api/me", TestContext.Current.CancellationToken);
        profile!.AppLanguage.ShouldBe("Uzbek");
    }

    [Fact]
    public async Task An_unknown_language_name_is_rejected()
    {
        var client = await _api.CreateAuthenticatedClientAsync(Random.Shared.NextInt64(1, long.MaxValue));

        var response = await client.PutAsJsonAsync(
            "/api/me/app-language", new { appLanguage = "French" }, TestContext.Current.CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var profile = await client.GetFromJsonAsync<ProfilePayload>("/api/me", TestContext.Current.CancellationToken);
        profile!.AppLanguage.ShouldBe("Uzbek");
    }

    internal sealed record ProfilePayload(
        Guid Id, string FirstName, int? BirthYear, decimal? Bodyweight,
        int? AvailableDaysPerWeek, int? SessionMinutes, string TimeZoneId, string? AppLanguage);

    internal sealed record ProblemPayload(string Title, int Status, string ErrorCode);
}
