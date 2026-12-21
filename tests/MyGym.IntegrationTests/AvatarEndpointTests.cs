using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using MyGym.Api.Endpoints;
using MyGym.Modules.Identity.Domain.Tests;
using Shouldly;

namespace MyGym.IntegrationTests;

[Collection(nameof(PostgresCollection))]
public class AvatarEndpointTests(PostgresFixture postgres) : IAsyncLifetime
{
    private const string TelegramPhoto = "https://t.me/i/userpic/320/abc.jpg";
    private ApiFixture _api = null!;

    public ValueTask InitializeAsync()
    {
        _api = new ApiFixture(postgres);
        return ValueTask.CompletedTask;
    }

    public async ValueTask DisposeAsync() => await _api.DisposeAsync();

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private Task<HttpClient> SignInAsync(string? photoUrl = null) =>
        _api.CreateAuthenticatedClientAsync(Random.Shared.NextInt64(1, long.MaxValue), photoUrl: photoUrl);

    private static MultipartFormDataContent Upload(byte[] bytes, string partName = "file")
    {
        var file = new ByteArrayContent(bytes);
        file.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        return new MultipartFormDataContent { { file, partName, "avatar.jpg" } };
    }

    private static async Task<ProfilePayload> UploadAsync(HttpClient client, byte[]? bytes = null)
    {
        var response = await client.PutAsync("/api/me/avatar", Upload(bytes ?? TestJpeg.Build()), Ct);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return (await response.Content.ReadFromJsonAsync<ProfilePayload>(Ct))!;
    }

    [Fact]
    public async Task Uploading_returns_the_profile_with_the_uploaded_avatar()
    {
        var client = await SignInAsync();
        var jpeg = TestJpeg.Build(extraSegments: [TestJpeg.Exif("GPS-SECRET")]);

        var profile = await UploadAsync(client, jpeg);

        var avatar = profile.Avatar.ShouldNotBeNull();
        var upload = avatar.Upload.ShouldNotBeNull();
        avatar.Source.ShouldBe("Uploaded");
        upload.Url.ShouldBe($"/api/avatars/{upload.Id}");
        avatar.Url.ShouldBe(upload.Url);
        upload.FileName.ShouldBe("avatar.jpg");
        upload.ContentType.ShouldBe("image/jpeg");
        upload.SizeBytes.ShouldBe(TestJpeg.Build().Length);
    }

    [Fact]
    public async Task The_image_is_served_without_sign_in_and_cached_for_good()
    {
        var client = await SignInAsync();
        var profile = await UploadAsync(client, TestJpeg.Build(extraSegments: [TestJpeg.Exif("GPS-SECRET")]));

        using var anonymous = _api.CreateClient();
        var response = await anonymous.GetAsync(profile.Avatar!.Url, Ct);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        response.Content.Headers.ContentType!.MediaType.ShouldBe("image/jpeg");
        response.Headers.CacheControl!.ToString().ShouldBe("public, max-age=31536000, immutable");
        response.Headers.GetValues("X-Content-Type-Options").ShouldContain("nosniff");
        response.Headers.GetValues("Content-Security-Policy").ShouldContain("default-src 'none'; sandbox");
        response.Headers.GetValues("Cross-Origin-Resource-Policy").ShouldContain("same-origin");
        var bytes = await response.Content.ReadAsByteArrayAsync(Ct);
        TestJpeg.Contains(bytes, "GPS-SECRET").ShouldBeFalse();
        bytes.Length.ShouldBe(profile.Avatar.Upload!.SizeBytes);
    }

    [Fact]
    public async Task Replacing_gives_a_new_address_and_the_old_one_404s()
    {
        var client = await SignInAsync();
        var first = await UploadAsync(client);

        var second = await UploadAsync(client);

        second.Avatar!.Url.ShouldNotBe(first.Avatar!.Url);
        (await client.GetAsync(first.Avatar.Url, Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await client.GetAsync(second.Avatar.Url, Ct)).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Removing_falls_back_to_the_telegram_photo()
    {
        var client = await SignInAsync(TelegramPhoto);
        await UploadAsync(client);

        var response = await client.DeleteAsync("/api/me/avatar", Ct);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var avatar = (await response.Content.ReadFromJsonAsync<ProfilePayload>(Ct))!.Avatar.ShouldNotBeNull();
        avatar.Source.ShouldBe("Telegram");
        avatar.Url.ShouldBe(TelegramPhoto);
        avatar.Upload.ShouldBeNull();
    }

    [Fact]
    public async Task Removing_twice_is_fine()
    {
        var client = await SignInAsync();
        await UploadAsync(client);

        (await client.DeleteAsync("/api/me/avatar", Ct)).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await client.DeleteAsync("/api/me/avatar", Ct)).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Without_any_photo_avatar_is_null()
    {
        var client = await SignInAsync();

        var profile = await client.GetFromJsonAsync<ProfilePayload>("/api/me", Ct);

        profile!.Avatar.ShouldBeNull();
    }

    [Fact]
    public async Task Saving_the_profile_keeps_the_avatar()
    {
        var client = await SignInAsync();
        await UploadAsync(client);

        var response = await client.PatchAsJsonAsync("/api/me", new
        {
            preferredUnit = "Kilograms",
            loadingIncrement = 2.5m,
            experienceLevel = "Beginner",
            timeZoneId = "UTC"
        }, Ct);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.Content.ReadFromJsonAsync<ProfilePayload>(Ct))!.Avatar!.Source.ShouldBe("Uploaded");
    }

    [Fact]
    public async Task Setting_the_language_keeps_the_avatar()
    {
        var client = await SignInAsync();
        await UploadAsync(client);

        var response = await client.PutAsJsonAsync("/api/me/app-language", new { appLanguage = "Russian" }, Ct);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.Content.ReadFromJsonAsync<ProfilePayload>(Ct))!.Avatar!.Source.ShouldBe("Uploaded");
    }

    [Fact]
    public async Task A_request_without_a_file_part_is_400()
    {
        var client = await SignInAsync();

        var response = await client.PutAsync("/api/me/avatar", Upload(TestJpeg.Build(), partName: "photo"), Ct);

        await ShouldBeProblemAsync(response, HttpStatusCode.BadRequest, "avatar.file_missing");
    }

    [Fact]
    public async Task A_png_is_415()
    {
        var client = await SignInAsync();
        byte[] png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0];

        var response = await client.PutAsync("/api/me/avatar", Upload(png), Ct);

        await ShouldBeProblemAsync(response, HttpStatusCode.UnsupportedMediaType, "avatar.type_unsupported");
    }

    [Fact]
    public async Task Wrong_dimensions_are_422()
    {
        var client = await SignInAsync();

        var response = await client.PutAsync("/api/me/avatar", Upload(TestJpeg.Build(128, 128)), Ct);

        await ShouldBeProblemAsync(response, HttpStatusCode.UnprocessableContent, "avatar.dimensions_invalid");
    }

    // Each upload rewrites up to 100 KB in PostgreSQL, and the server's disk is small.
    [Fact]
    public async Task Uploads_are_limited_per_user()
    {
        var client = await SignInAsync();
        for (var i = 0; i < AvatarEndpoints.UploadsPerMinute; i++)
            (await client.PutAsync("/api/me/avatar", Upload(TestJpeg.Build()), Ct)).StatusCode.ShouldBe(HttpStatusCode.OK);

        var response = await client.PutAsync("/api/me/avatar", Upload(TestJpeg.Build()), Ct);

        response.StatusCode.ShouldBe(HttpStatusCode.TooManyRequests);
        var otherUser = await SignInAsync();
        var otherResponse = await otherUser.PutAsync("/api/me/avatar", Upload(TestJpeg.Build()), Ct);
        otherResponse.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task More_than_100_KB_is_413()
    {
        var client = await SignInAsync();
        var padded = new byte[102_401];
        TestJpeg.Build().CopyTo(padded, 0);

        var response = await client.PutAsync("/api/me/avatar", Upload(padded), Ct);

        await ShouldBeProblemAsync(response, HttpStatusCode.RequestEntityTooLarge, "avatar.too_large");
    }

    [Theory]
    [InlineData("/api/avatars/0198f6a0-0000-7000-8000-000000000000")]
    [InlineData("/api/avatars/not-a-guid")]
    public async Task An_unknown_or_malformed_avatar_id_is_404(string url)
    {
        using var anonymous = _api.CreateClient();

        (await anonymous.GetAsync(url, Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Avatar_endpoints_under_me_require_sign_in()
    {
        using var anonymous = _api.CreateClient();

        (await anonymous.PutAsync("/api/me/avatar", Upload(TestJpeg.Build()), Ct)).StatusCode
            .ShouldBe(HttpStatusCode.Unauthorized);
        (await anonymous.DeleteAsync("/api/me/avatar", Ct)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task The_photo_link_is_set_updated_and_cleared_by_sign_in()
    {
        var telegramId = Random.Shared.NextInt64(1, long.MaxValue);
        const string later = "https://t.me/i/userpic/320/later.jpg";

        var first = await _api.CreateAuthenticatedClientAsync(telegramId, photoUrl: TelegramPhoto);
        (await first.GetFromJsonAsync<ProfilePayload>("/api/me", Ct))!.Avatar!.Url.ShouldBe(TelegramPhoto);

        var second = await _api.CreateAuthenticatedClientAsync(telegramId, photoUrl: later);
        (await second.GetFromJsonAsync<ProfilePayload>("/api/me", Ct))!.Avatar!.Url.ShouldBe(later);

        var third = await _api.CreateAuthenticatedClientAsync(telegramId);
        (await third.GetFromJsonAsync<ProfilePayload>("/api/me", Ct))!.Avatar.ShouldBeNull();
    }

    private static async Task ShouldBeProblemAsync(HttpResponseMessage response, HttpStatusCode status, string errorCode)
    {
        response.StatusCode.ShouldBe(status);
        var problem = await response.Content.ReadFromJsonAsync<ProblemPayload>(Ct);
        problem!.ErrorCode.ShouldBe(errorCode);
    }

    internal sealed record UploadPayload(Guid Id, string Url, string FileName, string ContentType, int SizeBytes);
    internal sealed record AvatarPayload(string Source, string Url, UploadPayload? Upload);
    internal sealed record ProfilePayload(Guid Id, AvatarPayload? Avatar);
    internal sealed record ProblemPayload(string Title, int Status, string ErrorCode);
}
