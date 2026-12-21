using Microsoft.AspNetCore.Mvc;
using MyGym.Api.Auth;
using MyGym.Api.Errors;
using MyGym.Modules.Identity.Application;
using MyGym.Modules.Identity.Domain;
using MyGym.Modules.Identity.Domain.Avatars;
using MyGym.SharedKernel;

namespace MyGym.Api.Endpoints;

public static class AvatarEndpoints
{
    /// <summary>The rate-limiter policy on uploads, registered in Program.cs.</summary>
    public const string UploadRateLimitPolicy = "avatar-upload";

    /// <summary>
    /// Uploads one user may make a minute. Each rewrites up to 100 KB in PostgreSQL, leaving dead
    /// rows and write-ahead log behind, and the server's disk is small.
    /// </summary>
    public const int UploadsPerMinute = 5;

    // Above the 100 KB file limit by enough for the multipart framing, so an oversized photo gets
    // avatar.too_large rather than the server's bare 413.
    private const int UploadRequestLimitBytes = 131_072;
    private const string ImageCacheControl = "public, max-age=31536000, immutable";

    private const string UploadDescription =
        "Uploads or replaces the signed-in user's profile photo. multipart/form-data with one part named " +
        "`file`: a JPEG of exactly 256 × 256 pixels and at most 102400 bytes. The type is checked from the " +
        "bytes, and metadata (EXIF, comments) is removed before storing. Each upload gets a new id and a " +
        "new image address; the previous address then answers 404. Returns the updated profile.";

    public static void MapAvatarEndpoints(this IEndpointRouteBuilder app)
    {
        var me = app.MapGroup("/api/me/avatar").RequireAuthorization();

        // Bearer tokens only, never cookies, so there is no cross-site form post to forge; minimal
        // APIs would otherwise demand an antiforgery token for a file upload.
        me.MapPut("", async (
            [FromForm] IFormFile? file,
            ICurrentUser currentUser,
            ICommandHandler<UploadAvatarCommand, ProfileResponse> handler,
            CancellationToken ct) =>
        {
            if (file is null)
                return Problem(IdentityErrors.AvatarFileMissing, "Send the photo as a multipart part named 'file'.");

            // Checked before copying the part. The form itself is already buffered by now, bounded by
            // this endpoint's 128 KB request limit and Kestrel's 256 KB cap for every request.
            if (file.Length > JpegAvatarImage.MaxBytes)
                return Problem(IdentityErrors.AvatarTooLarge, $"An avatar may be at most {JpegAvatarImage.MaxBytes} bytes.");

            var content = new byte[file.Length];
            await using (var stream = file.OpenReadStream())
                await stream.ReadExactlyAsync(content, ct);

            var result = await handler.HandleAsync(new UploadAvatarCommand(currentUser.UserId, content), ct);
            return result.ToHttpResult();
        })
        .DisableAntiforgery()
        .Accepts<IFormFile>("multipart/form-data")
        .Produces<ProfileResponse>()
        .ProducesProblem(StatusCodes.Status400BadRequest)
        .ProducesProblem(StatusCodes.Status401Unauthorized)
        .ProducesProblem(StatusCodes.Status413PayloadTooLarge)
        .ProducesProblem(StatusCodes.Status415UnsupportedMediaType)
        .ProducesProblem(StatusCodes.Status422UnprocessableEntity)
        .WithDescription(UploadDescription)
        .WithMetadata(new RequestSizeLimitAttribute(UploadRequestLimitBytes))
        .RequireRateLimiting(UploadRateLimitPolicy);

        me.MapDelete("", async (
            ICurrentUser currentUser,
            ICommandHandler<RemoveAvatarCommand, ProfileResponse> handler,
            CancellationToken ct) =>
            (await handler.HandleAsync(new RemoveAvatarCommand(currentUser.UserId), ct)).ToHttpResult())
        .Produces<ProfileResponse>()
        .ProducesProblem(StatusCodes.Status401Unauthorized)
        .WithDescription("Removes the uploaded profile photo; the Telegram photo, if any, shows again. " +
                         "Removing when there is none is not an error. Returns the updated profile.");

        // No sign-in: an <img> cannot send a bearer token. The id is a random UUID handed only to
        // signed-in users, and it changes with every upload, so the image can be cached for good.
        app.MapGet("/api/avatars/{avatarId:guid}", async (
            Guid avatarId,
            HttpContext context,
            IQueryHandler<GetAvatarImageQuery, AvatarImageResponse> handler,
            CancellationToken ct) =>
        {
            var result = await handler.HandleAsync(new GetAvatarImageQuery(AvatarId.From(avatarId)), ct);
            if (result.IsFailure)
                return result.ToHttpResult();

            context.Response.Headers.CacheControl = ImageCacheControl;
            context.Response.Headers.XContentTypeOptions = "nosniff";
            // Uploaded bytes on the app's own origin: even if a browser were talked into treating
            // them as a document, it could run nothing and reach nothing. Other sites cannot embed it.
            context.Response.Headers.ContentSecurityPolicy = "default-src 'none'; sandbox";
            context.Response.Headers["Cross-Origin-Resource-Policy"] = "same-origin";
            return Results.File(result.Value.Content, result.Value.ContentType);
        })
        .AllowAnonymous()
        .Produces(StatusCodes.Status200OK, contentType: JpegAvatarImage.ContentType)
        .ProducesProblem(StatusCodes.Status404NotFound)
        .WithDescription("A profile photo: image/jpeg, 256 × 256, cached permanently. 404 for an unknown " +
                         "or replaced id.");
    }

    private static IResult Problem(string code, string message) =>
        Result.Failure(new Error(code, message)).ToHttpResult();
}
