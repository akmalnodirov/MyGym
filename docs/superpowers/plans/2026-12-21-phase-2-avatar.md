# Phase 2: Avatar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A profile photo on Profile: the Telegram photo by default, an uploaded and cropped photo
instead, initials when there is neither, and Remove.

**Architecture:** Identity gains `telegram_photo_url` on `users` (refreshed at every sign-in) and
an `avatars` table holding one validated, metadata-stripped 256 × 256 JPEG per user.
`PUT`/`DELETE /api/me/avatar` change it; `GET /api/avatars/{avatarId}` serves it without sign-in
under an unguessable id; `ProfileResponse` gains `avatar`. The Mini App adds a Profile card, an
`Avatar` component and a crop screen built from pure geometry functions and a canvas encoder.

**Tech Stack:** .NET 10 minimal APIs, EF Core + Npgsql, xUnit v3 + Shouldly + Testcontainers;
React 19, TanStack Query, react-router, Vitest + Testing Library + MSW.

**Spec:** [docs/superpowers/specs/2026-12-21-phase-2-avatar-design.md](../specs/2026-12-21-phase-2-avatar-design.md)

## Global Constraints

- No new npm or NuGet package; no SDK change.
- Upload limits: one file, part name `file`, at most **100 KB** (102 400 bytes), **JPEG only**,
  exactly **256 × 256** px. Endpoint request size limit **128 KB** (131 072 bytes).
- Client encoding: 256 × 256 canvas, JPEG quality **0.85**, then **0.7**, then **0.5** while over
  100 KB; still over → the upload-failed message.
- Crop zoom: smallest = the photo just covers the circle; largest = **4×** that.
- Image response: `image/jpeg`, `Cache-Control: public, max-age=31536000, immutable`.
- `telegram_photo_url`: absolute `https` URL, at most **512** characters, else stored as `NULL`.
- Error codes and statuses: `avatar.file_missing` 400, `avatar.too_large` 413,
  `avatar.type_unsupported` 415, `avatar.dimensions_invalid` 422, `avatar.not_found` 404.
- Every user-facing string in uz (Latin), ru and en; wording from spec §2.3.
- Design tokens of the redesign, light and dark. Commits: conventional, on `main`, no attribution.
- Backend tests: `dotnet test` from the repo root (Docker for Testcontainers). Client:
  `npm run verify` and `npm run build` in `clients/mini-app`.

## Review Focus

1. **A very large phone photo** (12–48 MP) on a low-end Android: the crop screen must not run out of
   memory. Task 7 downsizes the decoded photo to at most 2048 px on its longest side before
   cropping, and Task 9 checks it by hand with a large JPEG.
2. **A panorama or a very tall photo** (4000 × 500): the smallest zoom still covers the circle and
   dragging cannot uncover it. Task 6 test `covers the circle for a panorama`.
3. **A Telegram photo link that no longer loads** (404, network off): initials, never a broken
   image. Task 5 test `falls back to initials when the image fails`.
4. **Save tapped twice** before the upload lands: one upload. Task 7 test
   `a second Save while uploading sends nothing`.
5. **The same file picked twice in a row**: the second pick still opens the crop screen (a file
   input fires no change for an identical value). Task 5 test `picking the same file again opens
   the crop screen again`.

---

## File map

Backend (Identity module unless noted):
- `src/Shared/MyGym.SharedKernel/Ids.cs`, `src/Shared/MyGym.Shared.Infrastructure/Persistence/TypedIdConverters.cs` — `AvatarId`.
- `MyGym.Modules.Identity.Domain/Avatars/JpegAvatarImage.cs` — the byte reader and metadata stripping.
- `MyGym.Modules.Identity.Domain/Avatars/UserAvatar.cs`, `AvatarMetadata.cs`, `IUserAvatarRepository.cs`.
- `MyGym.Modules.Identity.Domain/IdentityErrors.cs`, `AppUser.cs` — codes; Telegram photo URL.
- `src/Shared/MyGym.Shared.Infrastructure/Auth/TelegramInitDataValidator.cs` — `photo_url`.
- `MyGym.Modules.Identity.Application/AuthenticateWithTelegram.cs` — refresh the link.
- `MyGym.Modules.Identity.Application/Avatars.cs` — response types, three handlers.
- `MyGym.Modules.Identity.Application/Profile.cs` — `ProfileResponse.Avatar`.
- `MyGym.Modules.Identity.Infrastructure/UserAvatarConfiguration.cs`, `UserAvatarRepository.cs`,
  `AppUserConfiguration.cs`, `IdentityDbContext.cs`, `IdentityInfrastructureExtensions.cs`, a migration.
- `src/Host/MyGym.Api/Endpoints/AvatarEndpoints.cs`, `Program.cs`, `Errors/ProblemDetailsMapper.cs`.

Client (`clients/mini-app`):
- `src/api/client.ts`, `src/api/mutations.ts`, `openapi.json`, `src/api/generated.ts`.
- `src/avatar/Avatar.tsx`, `initials.ts`, `cropGeometry.ts`, `encodeAvatar.ts`, `loadPhoto.ts`,
  `PickedPhotoProvider.tsx`, `ProfileCard.tsx`, `CropScreen.tsx`, `avatar.css`.
- `src/profile/ProfileScreen.tsx`, `src/routes.tsx`, `src/App.tsx` (provider), i18n catalogues,
  `src/errors/codes.ts`, `test/msw/*`, `README.md`.

---

### Task 1: The JPEG reader and the avatar's domain types

**Files:**
- Create: `src/Modules/Identity/MyGym.Modules.Identity.Domain/Avatars/JpegAvatarImage.cs`,
  `UserAvatar.cs`, `AvatarMetadata.cs`, `IUserAvatarRepository.cs` (same folder)
- Modify: `src/Shared/MyGym.SharedKernel/Ids.cs`,
  `src/Shared/MyGym.Shared.Infrastructure/Persistence/TypedIdConverters.cs`,
  `src/Modules/Identity/MyGym.Modules.Identity.Domain/IdentityErrors.cs`
- Test: `tests/MyGym.Modules.Identity.Domain.Tests/JpegAvatarImageTests.cs`,
  `tests/MyGym.Modules.Identity.Domain.Tests/TestJpeg.cs` (a byte builder for synthetic JPEGs)

**Interfaces:**
- Produces:
  - `public readonly record struct AvatarId(Guid Value)` with `New()` (v7) and `From(Guid)`, plus
    its EF converter registered in `AddTypedIds`.
  - `IdentityErrors.AvatarFileMissing = "avatar.file_missing"`, `AvatarTooLarge = "avatar.too_large"`,
    `AvatarTypeUnsupported = "avatar.type_unsupported"`, `AvatarDimensionsInvalid = "avatar.dimensions_invalid"`,
    `AvatarNotFound = "avatar.not_found"`.
  - `public sealed class JpegAvatarImage { public const int MaxBytes = 102_400; public const int SidePx = 256; public const string ContentType = "image/jpeg"; public byte[] Content { get; } public int WidthPx { get; } public int HeightPx { get; } public static Result<JpegAvatarImage> Read(ReadOnlySpan<byte> bytes); }`
    — `Content` is the stripped JPEG.
  - `public sealed class UserAvatar : Entity<AvatarId>` (or `AggregateRoot<AvatarId>`) with
    `UserId UserId`, `byte[] Content`, `string ContentType`, `int SizeBytes`, `int WidthPx`,
    `int HeightPx`, `DateTimeOffset CreatedAt`, and
    `public static UserAvatar Create(UserId userId, JpegAvatarImage image, DateTimeOffset now)` (new `AvatarId`).
  - `public sealed record AvatarMetadata(AvatarId Id, string ContentType, int SizeBytes);`
  - `public interface IUserAvatarRepository { Task<AvatarMetadata?> GetMetadataByUserAsync(UserId userId, CancellationToken ct); Task<UserAvatar?> GetByIdAsync(AvatarId id, CancellationToken ct); Task ReplaceForUserAsync(UserAvatar avatar, CancellationToken ct); Task DeleteByUserAsync(UserId userId, CancellationToken ct); }`

- [ ] **Step 1: Write the failing tests** in `JpegAvatarImageTests.cs`. `TestJpeg.Build(width, height, components = 3, sofMarker = 0xC0, extraSegments, trailingEoi = true)` assembles `FFD8`, an `APP0` JFIF segment, the extra segments, `DQT`, a SOF of the given marker, `DHT`, `SOS` with a few bytes of scan data, and `FFD9`.
  - `Reads_a_256_baseline_jpeg`: `Read(Build(256, 256))` succeeds; `WidthPx == 256`, `HeightPx == 256`.
  - `Reads_a_progressive_and_a_greyscale_jpeg`: SOF `0xC2`, and `components: 1`, both succeed.
  - `Strips_exif_and_comments_but_keeps_jfif`: extra segments `APP1` ("Exif\0\0" + `GPS-SECRET`) and
    `COM` ("hello"); the result's `Content` contains neither `GPS-SECRET` nor `hello`, still starts
    with `FFD8 FFE0`, ends with `FFD9`, and keeps the scan bytes unchanged.
  - `Rejects_wrong_dimensions`: `Build(255, 256)` and `Build(512, 512)` fail with `avatar.dimensions_invalid`.
  - `Rejects_more_than_100_KB`: a valid 256 JPEG followed by raw padding to 102 401 bytes fails
    with `avatar.too_large` (the size check runs on the input, before parsing; one segment cannot
    hold 100 KB, its length is 16-bit).
  - `Rejects_non_jpeg_bytes`: a PNG signature, an empty array, and `"FFD8"` alone fail with `avatar.type_unsupported`.
  - `Rejects_unsupported_frames`: SOF `0xC1`, `0xC3` and `components: 4` fail with `avatar.type_unsupported`.
  - `Rejects_a_missing_end_marker`: `trailingEoi: false` fails with `avatar.type_unsupported`.
  - `Never_throws_on_truncated_input`: for every prefix length of a valid JPEG, `Read` returns a
    failure or a success and never throws; a segment length pointing past the end fails.

- [ ] **Step 2: Run, expect failure.** `dotnet test tests/MyGym.Modules.Identity.Domain.Tests --filter JpegAvatarImageTests` → build fails (`JpegAvatarImage` missing).

- [ ] **Step 3: Implement.** The reader, exactly:
  ```text
  length > MaxBytes                          → too_large
  length < 4 or not FF D8                    → type_unsupported
  out = [FF D8]; pos = 2; frame = none
  loop:
    need FF at pos (skip extra FF fill bytes) else type_unsupported; marker = next byte
    marker D9, 01, D0–D7 before SOS           → type_unsupported
    need 2-byte big-endian length L >= 2, pos+2+L-2 within data else type_unsupported
    C0 or C2: precision == 8, components in {1,3}, read height, width → frame
    C1, C3, C5–C7, C9–CB, CD–CF               → type_unsupported
    E1–EF or FE: skip (not copied)
    DA (SOS): frame must be set; copy from this marker to the end; data must end FF D9; stop
    otherwise: copy the marker and segment
  frame width/height != 256                  → dimensions_invalid
  ```
  `UserAvatar.Create` copies `image.Content`, `ContentType`, sizes, `SizeBytes = Content.Length`.

- [ ] **Step 4: Run, expect pass.** Same command → all pass. Then `dotnet test tests/MyGym.ArchitectureTests` → pass (Domain stays pure).

- [ ] **Step 5: Commit.** `feat(identity): read, validate and strip avatar JPEGs`

---

### Task 2: The Telegram photo link at sign-in

**Files:**
- Modify: `src/Shared/MyGym.Shared.Infrastructure/Auth/TelegramInitDataValidator.cs`,
  `src/Modules/Identity/MyGym.Modules.Identity.Domain/AppUser.cs`,
  `src/Modules/Identity/MyGym.Modules.Identity.Application/AuthenticateWithTelegram.cs`
- Test: `tests/MyGym.Shared.Infrastructure.Tests/TelegramInitDataValidatorTests.cs`,
  `tests/MyGym.Modules.Identity.Domain.Tests/AppUserTests.cs`

**Interfaces:**
- Produces:
  - `TelegramUserInfo` gains `string? PhotoUrl = null` as its last positional parameter.
  - `AppUser.TelegramPhotoUrl { get; private set; }` (`string?`), `public const int TelegramPhotoUrlMaxLength = 512;`,
    `public void SyncTelegramPhoto(string? photoUrl)`, and `Register(..., DateTimeOffset now, string? telegramPhotoUrl = null)`.

- [ ] **Step 1: Write the failing tests.**
  - Validator: `Reads_photo_url_when_present`, signed in the form Telegram really sends, with
    escaped slashes (`"photo_url":"https:\/\/t.me\/i\/userpic\/320\/abc.jpg"`) → `PhotoUrl` is
    `https://t.me/i/userpic/320/abc.jpg`; `A_missing_photo_url_reads_as_null`; `A_non_string_photo_url_reads_as_null_and_sign_in_still_succeeds`
    (`"photo_url":5` → success, `PhotoUrl == null`).
  - `AppUser`: `Keeps_an_https_photo_url`; `Clears_the_photo_url_when_null`;
    `Drops_a_non_https_or_relative_or_too_long_url` (`http://t.me/x.jpg`, `/x.jpg`, `javascript:x`,
    `"https://t.me/" + new string('a', 500)` → `null`); `Register_stores_the_photo_url`.
- [ ] **Step 2: Run, expect failure.** `dotnet test tests/MyGym.Shared.Infrastructure.Tests tests/MyGym.Modules.Identity.Domain.Tests` → build fails.
- [ ] **Step 3: Implement.** Validator: an unreadable `photo_url` is `null`, never a failure.
  `SyncTelegramPhoto` keeps the value only when `Uri.TryCreate(value, UriKind.Absolute, out var uri)`,
  `uri.Scheme == Uri.UriSchemeHttps` and `value.Length <= 512`; else `null`. The handler passes
  `info.PhotoUrl` to `Register` for a new user and calls `user.SyncTelegramPhoto(info.PhotoUrl)` next
  to `TouchLastSeen` for an existing one.
- [ ] **Step 4: Run, expect pass.** Same command → pass.
- [ ] **Step 5: Commit.** `feat(identity): keep the Telegram photo link from every sign-in`

---

### Task 3: Persistence and the migration

**Files:**
- Create: `src/Modules/Identity/MyGym.Modules.Identity.Infrastructure/UserAvatarConfiguration.cs`,
  `UserAvatarRepository.cs`, migration `AddAvatars` (generated with `dotnet ef migrations add` as the
  existing Identity migrations were)
- Modify: `AppUserConfiguration.cs`, `IdentityDbContext.cs`, `IdentityInfrastructureExtensions.cs`
- Test: `tests/MyGym.IntegrationTests/IdentityPersistenceTests.cs`

**Interfaces:**
- Consumes: Task 1's `UserAvatar`, `AvatarMetadata`, `IUserAvatarRepository`; Task 2's `TelegramPhotoUrl`.
- Produces: table `identity.avatars` (spec §4.2 columns; unique index on `user_id`; FK to
  `users(id)` `ON DELETE CASCADE`); column `users.telegram_photo_url varchar(512) NULL`;
  `IUserAvatarRepository` registered scoped.

- [ ] **Step 1: Write the failing tests** in `IdentityPersistenceTests.cs`:
  - `An_avatar_round_trips_and_its_metadata_reads_without_content`: replace, then
    `GetMetadataByUserAsync` returns the id, `image/jpeg` and the size; `GetByIdAsync` returns the bytes.
  - `Replacing_an_avatar_removes_the_old_one`: two replaces; the first id's `GetByIdAsync` is `null`;
    one row for the user.
  - `Two_simultaneous_replaces_leave_one_avatar_and_no_error`: two repositories on two contexts run
    `ReplaceForUserAsync` concurrently via `Task.WhenAll`; neither throws; one row remains.
  - `Deleting_a_user_deletes_their_avatar`: remove the user and save; the avatar row is gone.
  - `The_telegram_photo_url_round_trips`.
- [ ] **Step 2: Run, expect failure.** `dotnet test tests/MyGym.IntegrationTests --filter IdentityPersistenceTests` → build fails.
- [ ] **Step 3: Implement.** `GetMetadataByUserAsync` projects (`Select(a => new AvatarMetadata(...))`), so the
  content column is never read. `ReplaceForUserAsync` is one SQL statement, which makes it atomic
  and race-safe and commits on its own (outside the unit of work, like
  `RefreshTokenRepository.DeleteAllForUserAsync`):
  ```sql
  INSERT INTO identity.avatars (id, user_id, content, content_type, size_bytes, width_px, height_px, created_at)
  VALUES (...)
  ON CONFLICT (user_id) DO UPDATE SET id = EXCLUDED.id, content = EXCLUDED.content,
    content_type = EXCLUDED.content_type, size_bytes = EXCLUDED.size_bytes,
    width_px = EXCLUDED.width_px, height_px = EXCLUDED.height_px, created_at = EXCLUDED.created_at
  ```
  via `ExecuteSqlInterpolatedAsync`. `DeleteByUserAsync` uses `ExecuteDeleteAsync`. Generate the
  migration; check it only adds the column, the table, the index and the FK.
- [ ] **Step 4: Run, expect pass.** Same command, then the whole `dotnet test` → pass.
- [ ] **Step 5: Commit.** `feat(identity): store avatars and the Telegram photo link`

---

### Task 4: Application handlers, endpoints and the contract

**Files:**
- Create: `src/Modules/Identity/MyGym.Modules.Identity.Application/Avatars.cs`,
  `src/Host/MyGym.Api/Endpoints/AvatarEndpoints.cs`,
  `tests/MyGym.IntegrationTests/AvatarEndpointTests.cs`
- Modify: `Profile.cs` (all three profile handlers), `Program.cs` (DI, map endpoints),
  `Errors/ProblemDetailsMapper.cs`, `tests/MyGym.Api.Tests/ProblemDetailsMapperTests.cs`,
  `tests/MyGym.IntegrationTests/ApiFixture.cs` (`BuildInitData(..., string? photoUrl = null)`, emitting
  the link with escaped slashes as Telegram does, and the same parameter on
  `CreateAuthenticatedClientAsync`), `tests/MyGym.IntegrationTests/AccountDeletionTests.cs`,
  `tests/MyGym.IntegrationTests/AuthEndpointTests.cs` or `ProfileEndpointTests.cs`
- Generated: `clients/mini-app/openapi.json`, `clients/mini-app/src/api/generated.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces (the wire contract the client tasks use):
  - `public enum AvatarSource { Uploaded = 1, Telegram = 2 }` (wire: `"Uploaded"`, `"Telegram"`).
  - `public sealed record AvatarUploadResponse(Guid Id, string Url, string FileName, string ContentType, int SizeBytes);` — `FileName` is `"avatar.jpg"`, `Url` is `/api/avatars/{id}`.
  - `public sealed record AvatarResponse(AvatarSource Source, string Url, AvatarUploadResponse? Upload);`
  - `ProfileResponse` gains `AvatarResponse? Avatar` as its last parameter;
    `ProfileResponse.From(AppUser user, AvatarMetadata? upload)`: upload → `Uploaded`; else a
    Telegram link → `Telegram` with `Upload = null`; else `null`.
  - Commands: `UploadAvatarCommand(UserId UserId, byte[] Content)` → `ProfileResponse`;
    `RemoveAvatarCommand(UserId UserId)` → `ProfileResponse`;
    `GetAvatarImageQuery(AvatarId AvatarId)` → `AvatarImageResponse(byte[] Content, string ContentType)`.
  - `PUT /api/me/avatar` (multipart, part `file`), `DELETE /api/me/avatar`, `GET /api/avatars/{avatarId:guid}` (anonymous).

- [ ] **Step 1: Write the failing tests** in `AvatarEndpointTests.cs` (build uploads with the Task 1
  `TestJpeg` helper, copied or linked into the integration project):
  - `Uploading_returns_the_profile_with_the_uploaded_avatar`: 200; `avatar.source == "Uploaded"`,
    `avatar.url == avatar.upload.url == "/api/avatars/{upload.id}"`, `fileName == "avatar.jpg"`,
    `contentType == "image/jpeg"`, `sizeBytes` equals the stripped length.
  - `The_image_is_served_without_sign_in_and_cached_for_good`: an unauthenticated client gets 200,
    `Content-Type: image/jpeg`, `Cache-Control` `public, max-age=31536000, immutable`, and bytes
    without the test's EXIF marker text.
  - `Replacing_gives_a_new_address_and_the_old_one_404s`.
  - `Removing_falls_back_to_the_telegram_photo`: sign in with `photoUrl`; upload; `DELETE` → 200,
    `avatar.source == "Telegram"`, `avatar.url` equals the link, `avatar.upload == null`.
  - `Removing_twice_is_fine` (200 both times) and `Without_any_photo_avatar_is_null`.
  - `Saving_the_profile_keeps_the_avatar` and `Setting_the_language_keeps_the_avatar`: upload, then
    `PATCH /api/me` (and `PUT /api/me/app-language`); the response's `avatar.source == "Uploaded"`.
    The client writes these responses straight into its profile cache, so a missing `avatar` would
    make the photo vanish.
  - Rejections, each with its `errorCode`: no `file` part → 400 `avatar.file_missing`; a PNG → 415
    `avatar.type_unsupported`; 128 × 128 → 422 `avatar.dimensions_invalid`; 101 KB → 413 `avatar.too_large`.
  - `An_unknown_or_malformed_avatar_id_is_404`.
  - `Avatar_endpoints_under_me_require_sign_in`: `PUT` and `DELETE` without a token → 401.
  - Sign-in: `The_photo_link_is_set_updated_and_cleared_by_sign_in` (sign in three times with
    link A, link B, none; `GET /api/me` shows A, then B, then `avatar == null`).
  - `AccountDeletionTests`: `Deleting_the_account_deletes_the_avatar` (the image URL 404s after).
  - `ProblemDetailsMapperTests`: the five codes map to 400, 413, 415, 422, 404.
- [ ] **Step 2: Run, expect failure.** `dotnet test tests/MyGym.IntegrationTests --filter "AvatarEndpointTests|AccountDeletionTests"` and `dotnet test tests/MyGym.Api.Tests` → fail.
- [ ] **Step 3: Implement.**
  - Handlers: upload checks the user exists (`identity.user_not_found` otherwise), reads with
    `JpegAvatarImage.Read`, `UserAvatar.Create`, `ReplaceForUserAsync`, returns the profile with the
    new metadata. Remove deletes and returns the profile. All three existing profile handlers read
    `GetMetadataByUserAsync` for `From`.
  - Endpoints: `PUT` takes `[FromForm] IFormFile? file` with `.DisableAntiforgery()`,
    `RequestSizeLimitAttribute(131_072)`, `.Accepts<IFormFile>("multipart/form-data")`,
    `Produces<ProfileResponse>()` and `ProducesProblem` for 400/413/415/422; a `file.Length` over
    102 400 answers `avatar.too_large` without reading it. `GET` is `.AllowAnonymous()`, returns
    `Results.File(content, "image/jpeg")` with the cache header, `Produces(200, contentType: "image/jpeg")`,
    and 404 `avatar.not_found` through the standard ProblemDetails. The OpenAPI description of `PUT`
    states the limits (`FILE-02`).
  - Then `OPENAPI_PORT=5299 bash scripts/dump-openapi.sh clients/mini-app/openapi.json`, restore the
    `servers` URL to 5199 (HANDOFF), and `npm run api:types` in `clients/mini-app`.
- [ ] **Step 4: Run, expect pass.** `dotnet test` (all) → pass. `npm run verify` in `clients/mini-app` → pass
  (fixtures may need `avatar: null` added to typecheck; add it).
- [ ] **Step 5: Commit.** `feat(api): upload, remove and serve avatars`

---

### Task 5: Client data layer, the Avatar component and the Profile card

**Files:**
- Create: `clients/mini-app/src/avatar/Avatar.tsx`, `initials.ts`, `PickedPhotoProvider.tsx`,
  `ProfileCard.tsx`, `avatar.css`, `avatar.test.tsx`
- Modify: `src/api/client.ts` (+ `client.test.ts`), `src/api/mutations.ts`, `src/profile/ProfileScreen.tsx`,
  `src/routes.tsx` (`ProfileRoute` passes `onOpenCrop`), `src/App.tsx` (mount `PickedPhotoProvider`
  beside `ProfileDraftProvider`), `src/i18n/en.ts`, `uz.ts`, `ru.ts`, `src/errors/codes.ts`,
  `test/msw/handlers.ts`, `test/msw/fixtures.ts`

**Interfaces:**
- Consumes: Task 4's `components["schemas"]["AvatarResponse"]` and `ProfileResponse.avatar`.
- Produces:
  - `ApiRequestInit.formData?: FormData` — sent as the body with no explicit content type.
  - `useUploadAvatar(): UseMutationResult<Profile, ApiError, Blob>` (PUT `/me/avatar`, part `file`,
    filename `avatar.jpg`) and `useRemoveAvatar(): UseMutationResult<Profile, ApiError, void>`; both
    write the returned profile into `qk.profile()` in the mutation's own `onSuccess`.
  - `initialsOf(firstName: string, locale: string): string` — the first code point, upper-cased with `toLocaleUpperCase(locale)`.
  - `<Avatar url={string | null} firstName={string} size={number} />`.
  - `interface PickedPhoto { source: CanvasImageSource; width: number; height: number; displayUrl: string }`
    — `source` is what the encoder draws from, `displayUrl` what the crop screen shows.
  - `PickedPhotoProvider` / `usePickedPhoto(): { photo: PickedPhoto | null; setPhoto(photo: PickedPhoto | null): void }`;
    clearing revokes `displayUrl` when it is an object URL.
  - `loadPhoto(file: File): Promise<PickedPhoto>` in `src/avatar/loadPhoto.ts` (object URL +
    `img.decode()`; a photo over 2048 px on its longest side is redrawn onto a canvas at most
    2048 px, which becomes `source` and, via `toBlob`, `displayUrl` — Review Focus 1); rejects when
    the WebView cannot decode it.
  - Catalogue namespace `avatar`: `changePhoto`, `remove`, `cropTitle`, `save`, `cannotOpen`,
    `uploadFailed`, `removeFailed`, `zoom` ("Zoom" / "Kattalashtirish" / "Масштаб"), `photoLabel`
    ("Profile photo" / "Profil rasmi" / "Фото профиля"); the four upload codes in `errors`, each
    reading as `uploadFailed`'s sentence.

- [ ] **Step 1: Write the failing tests** in `avatar.test.tsx` and `client.test.ts`:
  - `client.test.ts`: `sends FormData as the body without a JSON content type`.
  - `initialsOf`: `"akmal"` → `"A"`; `"ömer"` → `"Ö"`; `"👍x"` → `"👍"`; `"o'tkir"` in `uz` → `"O"`.
  - `shows the uploaded photo` / `shows the Telegram photo` (an `img` with the URL and the `photoLabel` alt).
  - `shows initials when there is no avatar`.
  - `falls back to initials when the image fails` (fire `error` on the `img`) — Review Focus 3.
  - `Remove shows only for an uploaded photo`, and `Remove sends DELETE and shows the Telegram photo after`.
  - `a remove failure shows the removeFailed banner`.
  - `an undecodable photo shows cannotOpen and does not navigate` (`loadPhoto` mocked to reject).
  - `picking the same file again opens the crop screen again` — Review Focus 5 (the input's value is reset after each pick).
  - The catalogue-parity test that already exists passes with the new keys in all three languages.
- [ ] **Step 2: Run, expect failure.** `npm test -- avatar client` in `clients/mini-app` → fail.
- [ ] **Step 3: Implement.** The card per spec §2.1 sketch, above the Settings group; name from
  `firstName`, `@username` when present. Change photo is a button that clicks a hidden
  `<input type="file" accept="image/*">`; on change: `loadPhoto` → `setPhoto` → `onOpenCrop()`, or the
  `cannotOpen` banner. The initials tint is `--accent-tint` with `--accent` text (our call within
  the tokens). The MSW handlers gain `PUT`/`DELETE /api/me/avatar` updating the mutable profile and
  `GET /api/avatars/:id` returning a small JPEG.
- [ ] **Step 4: Run, expect pass.** `npm run verify` → pass.
- [ ] **Step 5: Commit.** `feat(mini-app): profile card with the avatar, initials and Remove`

---

### Task 6: Crop geometry

**Files:**
- Create: `clients/mini-app/src/avatar/cropGeometry.ts`, `cropGeometry.test.ts`

**Interfaces:**
- Produces (all pure; `frame` is the circle's diameter in CSS px; `x`, `y` are the image's top-left
  in frame coordinates; `scale` is CSS px per image px):
  - `interface Size { width: number; height: number }`, `interface Crop { scale: number; x: number; y: number }`.
  - `minScale(image: Size, frame: number): number` = `frame / min(width, height)`; `MAX_ZOOM = 4`.
  - `initialCrop(image, frame): Crop` — min scale, centred.
  - `clampCrop(crop, image, frame): Crop` — scale into `[min, 4·min]`, `x ∈ [frame − width·scale, 0]`, same for `y`.
  - `panCrop(crop, dx, dy, image, frame): Crop`.
  - `zoomCrop(crop, nextScale, focus: { x: number; y: number }, image, frame): Crop` — keeps `focus`
    fixed: `x' = fx − (fx − x)·(next/scale)`, then clamps.
  - `sliderToScale(value: number, min: number): number` = `min · 4^value` for `value ∈ [0, 1]`, and `scaleToSlider` its inverse.
  - `sourceSquare(crop, frame): { sx: number; sy: number; size: number }` = `{ −x/scale, −y/scale, frame/scale }`.

- [ ] **Step 1: Write the failing tests:** `starts centred at the smallest zoom` (4000 × 3000, frame 300:
  scale 0.1, x −50, y 0); `covers the circle for a panorama` (4000 × 500 — Review Focus 2: min scale
  0.6, any pan keeps `x + width·scale ≥ frame` and `x ≤ 0`); `zoom never goes below cover or above 4×`;
  `pinch keeps the point under the fingers fixed`; `slider and scale round-trip`;
  `the source square stays inside the image` (after random pans and zooms, `sx ≥ 0`, `sy ≥ 0`,
  `sx + size ≤ width`, `sy + size ≤ height`, within 1e-9).
- [ ] **Step 2: Run, expect failure.** `npm test -- cropGeometry` → fail.
- [ ] **Step 3: Implement** to the formulas above.
- [ ] **Step 4: Run, expect pass.** `npm test -- cropGeometry` → pass.
- [ ] **Step 5: Commit.** `feat(mini-app): crop geometry for the avatar`

---

### Task 7: The crop screen and the upload

**Files:**
- Create: `clients/mini-app/src/avatar/encodeAvatar.ts`, `CropScreen.tsx`, `CropScreen.test.tsx`
- Modify: `src/routes.tsx` (`profile/photo` route; `parentOf` already maps `/profile/*` to Profile),
  `src/telegram/runtime.ts` and `fake-runtime.ts` (`setVerticalSwipesEnabled(enabled: boolean)`:
  calls `disableVerticalSwipes()` / `enableVerticalSwipes()` when the member exists and
  `isVersionAtLeast("7.7")`, the same gating as the colour setters),
  `src/profile/ProfileScreen.tsx` (a `photoSaved` notice), `src/avatar/avatar.css`

**Interfaces:**
- Consumes: Task 5's `usePickedPhoto`, `useUploadAvatar`; Task 6's geometry.
- Produces:
  - `type AvatarEncoder = (source: CanvasImageSource, square: { sx: number; sy: number; size: number }) => Promise<Blob>;`
  - `encodeAvatar: AvatarEncoder` — draws to a 256 × 256 canvas and tries qualities 0.85, 0.7, 0.5
    until `blob.size ≤ 102_400`, else rejects.
  - `<CropScreen onDone={() => void} encode?: AvatarEncoder />` (default `encodeAvatar`).
  - `ProfileRoute` passes `photoSaved` from `location.state` so Profile shows its "Saved" notice.

- [ ] **Step 1: Write the failing tests** in `CropScreen.test.tsx` (stub `encode` resolving a small `Blob`;
  a fake `PickedPhoto` with `width`/`height` and a data-URL `displayUrl`):
  - `vertical swipes are off on the crop screen and back on after` (the fake runtime records it).
  - `Save uploads the encoded square and returns to Profile with the notice`.
  - `a second Save while uploading sends nothing` — Review Focus 4 (MSW counts one `PUT`).
  - `an upload failure keeps the crop and shows uploadFailed; Save again retries`.
  - `the slider zooms` (slider at max → the encoder receives `size` = frame/(4·min) in image px).
  - `without a picked photo the screen goes back to Profile`.
  - `the Main button reads Save in the current language`.
  - `encodeAvatar` unit test with a stubbed `canvas.toBlob` returning 150 KB, 120 KB, then 90 KB:
    resolves the third, having tried 0.85, 0.7, 0.5; all over → rejects.
- [ ] **Step 2: Run, expect failure.** `npm test -- CropScreen encodeAvatar` → fail.
- [ ] **Step 3: Implement** per spec §2.2: the photo as an absolutely positioned `<img>` (or canvas)
  transformed by the crop, a dimmed overlay with a transparent circle (a large `box-shadow` on a
  round element), `touch-action: none` on the crop surface (without it the WebView takes the gesture
  and fires `pointercancel`), Telegram's vertical swipes disabled while the screen is open (so
  dragging the photo down does not minimise the app), pointer events for drag and two-pointer pinch
  (`setPointerCapture`), `wheel` for
  desktop zoom, an `<input type="range" aria-label={t.avatar.zoom}>`; `useMainButton` with
  `loading: upload.isPending`; `onClick` ignores taps while pending; `useBackButton` is the shell's.
  `encode` is not called until Save. Revoke object URLs when the photo is cleared.
- [ ] **Step 4: Run, expect pass.** `npm run verify` and `npm run build` → pass; the build's bundle has no MSW or fixture code.
- [ ] **Step 5: Commit.** `feat(mini-app): crop screen for the profile photo`

---

### Task 8: Screenshot scenarios and docs

**Files:**
- Modify: `clients/mini-app/test/msw/scenarios.ts`, the dev-only bootstrap that applies scenarios,
  `clients/mini-app/README.md`

**Interfaces:**
- Produces scenarios `avatar-uploaded`, `avatar-telegram`, `avatar-none`, and `crop` (opens
  `/profile/photo` with a sample photo). Sample images are drawn at runtime on a canvas in the
  dev-only module, so no binary asset ships and nothing reaches the production bundle.

- [ ] **Step 1: Implement** the scenarios; document them in the README's scenario table.
- [ ] **Step 2: Verify.** `npm run verify`, `npm run build`; grep `dist/` for `avatar-uploaded` → no match.
- [ ] **Step 3: Commit.** `chore(mini-app): avatar screenshot scenarios`

---

### Task 9: Review, screenshots, release (the roadmap's steps)

- [ ] **Step 1: Whole-branch review** by one fresh reviewer on the most capable model; fix findings
  test-first. Then the read-only `architect` (database, a public unauthenticated endpoint). Then the
  automatic `api-conventions-advisor`.
- [ ] **Step 2: Screenshots** at 390 × 844, light and dark, uz/ru/en: Profile with each of the three
  avatar states, and the crop screen. Check by hand in the dev build with a 12 MP+ JPEG that the crop
  screen opens and saves (Review Focus 1). Send them to the owner for approval.
- [ ] **Step 2b: A real-phone check, by the owner, inside Telegram** (spec: option B "needs a check
  on a real phone"): the picker opens, drag and pinch move the photo, dragging down does not close
  the app, Save lands. If it is not done before the deploy, HANDOFF records it as unverified.
- [ ] **Step 3: Ask before deploying.** Both images (the API has a migration); Phase 1 ships with it.
  Check the server's free disk first.
- [ ] **Step 4: Docs.** HANDOFF (state, test counts, release notes, the total-storage watch item, and
  that image fetches share the per-IP bucket of follow-up 7, which must be fixed before a feed),
  the roadmap's status column; commit and push; give the owner the Phase 3 prompt.
