using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using MyGym.Shared.Infrastructure.Auth;
using Telegram.Bot;
using Telegram.Bot.Types;
using Telegram.Bot.Types.ReplyMarkups;

namespace MyGym.Api.Endpoints;

public static class TelegramWebhookEndpoints
{
    public const string SecretTokenHeader = "X-Telegram-Bot-Api-Secret-Token";
    public const string WebhookPath = "/api/telegram/webhook";

    /// <summary>
    /// I12: the secret-token check used to run inside the handler, after the `Update` parameter was
    /// already model-bound — which happens before any endpoint filter can run (filters execute
    /// after parameter binding, not before it), so only real middleware placed ahead of routing
    /// actually runs early enough. Without this, an unauthenticated caller forced up to the
    /// endpoint's request-size-limit worth of JSON deserialisation on every request, and malformed
    /// JSON returned a framework 400 instead of 401. Branched with UseWhen so it only runs for the
    /// webhook path and rejoins the main pipeline for everything else.
    /// </summary>
    public static IApplicationBuilder UseTelegramWebhookSecretGuard(this IApplicationBuilder app) =>
        app.UseWhen(
            context => context.Request.Path.StartsWithSegments(WebhookPath),
            branch => branch.Use(async (context, next) =>
            {
                var telegram = context.RequestServices.GetRequiredService<IOptions<TelegramAuthOptions>>();
                var presented = context.Request.Headers[SecretTokenHeader].ToString();

                if (!SecretTokensMatch(presented, telegram.Value.WebhookSecretToken))
                {
                    context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                    return;
                }

                await next(context);
            }));

    public static void MapTelegramWebhook(this IEndpointRouteBuilder app)
    {
        app.MapPost(WebhookPath, async (
                HttpRequest request,
                IOptions<MiniAppOptions> miniApp,
                ITelegramBotClient bot,
                CancellationToken ct) =>
            {
                if (!request.HasJsonContentType())
                {
                    return Results.StatusCode(StatusCodes.Status415UnsupportedMediaType);
                }

                Update? update;
                try
                {
                    update = await ReadUpdateAsync(request.Body, ct);
                }
                catch (BadHttpRequestException ex)
                {
                    // The body outgrew the request-size limit below while being read: 413, as model
                    // binding answered, rather than the 500 the exception handler would make of it.
                    return Results.StatusCode(ex.StatusCode);
                }

                if (update is null)
                {
                    return Results.BadRequest();
                }

                if (update.Message?.Text is "/start" && update.Message.Chat.Id is var chatId)
                {
                    await bot.SendMessage(
                        chatId: chatId,
                        text: "Salom! Mashg'ulotlarni yozib borish uchun ilovani ochadi.",
                        replyMarkup: new InlineKeyboardMarkup(
                            InlineKeyboardButton.WithWebApp("MyGym", new WebAppInfo { Url = miniApp.Value.Url })),
                        cancellationToken: ct);
                }

                // Always 200: Telegram retries anything else, and a retry storm is worse than a
                // silently ignored update type we do not handle yet.
                return Results.Ok();
            })
            .AllowAnonymous()
            // Kept out of the OpenAPI document. Telegram.Bot's Update is the root of a ~90-type
            // graph (Sticker, Giveaway, PassportData, ...) which would otherwise dominate the
            // document and the TypeScript the Mini App generates from it. This endpoint is
            // Telegram's contract, not ours, and no client of ours ever calls it.
            .ExcludeFromDescription()
            .WithMetadata(new RequestSizeLimitAttribute(64 * 1024));
    }

    /// <summary>
    /// Reads the update with Telegram.Bot's own serializer options instead of binding it through
    /// the host's. The host registers a global <c>JsonStringEnumConverter</c> for its own enums,
    /// and a converter registered in the options outranks the converters Telegram.Bot declares on
    /// its enum types, so binding <see cref="Update"/> that way failed on snake_case values such as
    /// the "bot_command" entity every real "/start" carries: the webhook answered each one with 400.
    /// Returns null for a body that is not a JSON update.
    /// </summary>
    private static async Task<Update?> ReadUpdateAsync(Stream body, CancellationToken ct)
    {
        try
        {
            return await JsonSerializer.DeserializeAsync<Update>(body, JsonBotAPI.Options, ct);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    /// <summary>
    /// Constant-time comparison of the presented header value against the configured webhook
    /// secret. <c>internal</c> rather than <c>private</c> so it can be unit-tested directly from
    /// MyGym.Api.Tests without standing up a host — see
    /// MyGym.Api.Tests/WebhookSecretTokenMatcherTests.cs and this project's AssemblyInfo.cs, which
    /// grants MyGym.Api.Tests InternalsVisibleTo access.
    /// </summary>
    internal static bool SecretTokensMatch(string presented, string expected)
    {
        var presentedBytes = Encoding.UTF8.GetBytes(presented);
        var expectedBytes = Encoding.UTF8.GetBytes(expected);

        // A length mismatch is decided before FixedTimeEquals rather than inside it — comparing
        // two different-length byte spans for equality isn't meaningful in the first place, and the
        // length of a webhook secret isn't itself a secret worth constant-time-protecting. A
        // missing header becomes an empty string here, which only ever matches an empty configured
        // secret — and AddValidatedAppSettings' eager validation guarantees WebhookSecretToken is
        // never blank, so a missing header always falls through to this branch and is rejected.
        return presentedBytes.Length == expectedBytes.Length
               && CryptographicOperations.FixedTimeEquals(presentedBytes, expectedBytes);
    }
}

public sealed class MiniAppOptions
{
    public const string SectionName = "MiniApp";

    public required string Url { get; init; }
}
