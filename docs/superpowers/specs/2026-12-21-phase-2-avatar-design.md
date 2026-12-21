# Phase 2: Avatar — design

**Date:** 2026-12-21. **Status:** draft, for the owner's approval.
**Roadmap:** [2026-12-20-roadmap.md](2026-12-20-roadmap.md), "Phase 2: avatar". This document details
the decisions locked there and contradicts none of them.
**Builds on:** Phase 1 (languages and timezone, `7cbfda1`), which is not deployed yet. Phase 2 ships
on top of it.

## 1. Intent

MyGym is meant to be a real public product ([backend design §1](2026-11-21-mygym-workout-logger-design.md)),
and its plan includes a social layer: friends, a feed, shared results, leaderboards. The avatar is
the first piece of how people will appear to each other. In this phase only the user sees their
own avatar, on Profile, but it is built so a later feed can show anyone's avatar without rework:

- the server knows every user's avatar, Telegram's included, rather than only the user's own phone;
- every uploaded photo has a permanent, cacheable address.

## 2. What the user sees

### 2.1 Profile card

A new card at the top of Profile, above the Settings group:

```
 Profile
 ┌───────────────────────────────┐
 │           ╭───────╮           │
 │           │ photo │  80 pt    │
 │           ╰───────╯           │
 │             Akmal             │
 │            @akmal             │
 │                               │
 │   Change photo    Remove      │
 └───────────────────────────────┘
 SETTINGS
 Language                O'zbekcha ›
 …
```

- The photo is a circle, 80 pt. What it shows, first match wins:
  1. the photo the user uploaded;
  2. their Telegram profile photo;
  3. their initials on a tinted circle.
- If an image fails to load (a Telegram link that stopped working, no network), the circle falls
  back to initials rather than a broken image.
- **Change photo** opens the phone's image picker (gallery or camera, as the phone offers).
- **Remove** shows only when the avatar is an uploaded photo. It deletes the uploaded photo at once,
  with no confirmation, and the Telegram photo (or initials) returns. *(Our call: the original is
  still on the phone, so nothing is lost that cannot be redone in a few seconds.)*
- Name and @username come from the profile the server already returns (`firstName`, `username`).
  No username, no second line.

### 2.2 Crop screen (the owner chose B)

A pushed screen at `/profile/photo`, with Telegram's Back button, like Language and Timezone:

```
 ┌───────────────────────────────┐
 │ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
 │ ░░░░░░╭───────────────╮░░░░░░ │
 │ ░░░░░░│               │░░░░░░ │   one finger: move
 │ ░░░░░░│     photo     │░░░░░░ │   two fingers: zoom
 │ ░░░░░░│               │░░░░░░ │
 │ ░░░░░░╰───────────────╯░░░░░░ │
 │ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
 │   −  ──────●──────────────  + │   zoom slider
 │                               │
 │ [            Save           ] │   Telegram Main button
 └───────────────────────────────┘
```

- The picked photo fills the screen behind a dimmed overlay with a clear circle in the middle.
- One finger drags the photo; two fingers pinch to zoom. A zoom slider under the frame does the same
  for Telegram Desktop and for anyone who finds pinching awkward. *(Our call.)* On desktop, the
  mouse drags and the wheel zooms.
- The photo always covers the whole circle: the smallest zoom just fills it, the largest is 4×, and
  dragging stops at the photo's edges. It opens centred at the smallest zoom.
- **Save** (Main button, with its progress spinner while uploading) uploads the circle's square and
  returns to Profile, which shows the new photo and the existing short "Saved" notice. A photo
  saves on its own, separately from the form: unsaved edits to other fields stay as they were, with
  their own Save still showing, and the "Saved" notice refers to the photo. *(Our call.)*
- **Back** discards the crop and returns to Profile; nothing is uploaded.
- An upload failure shows the standard error banner on the crop screen, keeping the crop, so Save
  can be tapped again.
- A photo the WebView cannot open (for example HEIC on some Android phones) never reaches the crop
  screen: Profile shows "This photo can't be opened. Choose another." instead.

### 2.3 Wording

Every string exists in Uzbek (Latin), Russian and English, in the existing catalogues. Proposed,
for the owner to correct from the screenshots:

| Key | uz | ru | en |
| --- | --- | --- | --- |
| change photo | Rasmni o'zgartirish | Изменить фото | Change photo |
| remove | O'chirish | Удалить | Remove |
| crop title | Rasmni joylashtiring | Переместите и масштабируйте | Move and scale |
| save | Saqlash | Сохранить | Save |
| can't open | Bu rasmni ochib bo'lmadi. Boshqasini tanlang. | Не удалось открыть фото. Выберите другое. | This photo can't be opened. Choose another. |
| upload failed | Rasm saqlanmadi. Qayta urinib ko'ring. | Не удалось сохранить фото. Попробуйте ещё раз. | The photo wasn't saved. Try again. |
| removed failed | Rasm o'chirilmadi. Qayta urinib ko'ring. | Не удалось удалить фото. Попробуйте ещё раз. | The photo wasn't removed. Try again. |

Server error codes (§4.4) map to these through the existing `messageFor` table.

## 3. Goals, non-goals, anti-goals

**Goals**
- The Profile card with the three-step fallback, Change photo, the crop screen and Remove.
- The server keeps each user's Telegram photo link and their uploaded photo, and answers both in the
  profile.
- A permanent, cacheable address for each uploaded photo, readable without signing in.

**Non-goals (this phase)**
- Avatars anywhere but Profile: Today, History and the feed do not exist as places for them yet.
- Several sizes of one photo (`FILE-05`). One 256 × 256 image serves an 80 pt circle and any later
  thumbnail.
- Moderation or scanning of uploaded images (`FILE-07`'s scan clause). Only the uploader sees their
  photo in this phase; scanning becomes required when the social layer shows photos to others, and
  belongs to that phase.
- Fetching photos through the Bot API (`getUserProfilePhotos`). See §5.1.
- Editing the name. It stays what Telegram sent at registration.

**Anti-goals (failure even if it works)**
- An upload bigger than about 100 KB ever being stored. The server's disk is nearly full.
- The app breaking, or showing a broken-image icon, for a user whose Telegram photo is hidden.
- A new npm or NuGet package, or any SDK change. Everything here is a few dozen lines of our own
  code or the platform (canvas, pointer events).

## 4. The how (decided)

### 4.1 Approaches considered

**Cropping.**
- *A. Automatic centre crop.* Cheap, but a tall gym selfie loses the top of the head.
- *B. A crop screen with drag, pinch and zoom.* **Chosen by the owner**: familiar from Telegram, and
  the only one that keeps the face in the circle.

**Who can open a photo's address.**
- *A. An unguessable address readable without signing in*, `/api/avatars/{avatarId}` with a random
  UUID. **Chosen by the owner.** It loads with a plain `<img>`, phones cache it permanently because a
  new photo gets a new address, and a later feed needs nothing extra. Anyone holding the address can
  see the image; the address is only handed to signed-in users. Telegram serves profile photos the
  same way.
- *B. Every image fetch signed in.* An `<img>` cannot send the bearer token, so every screen showing
  a face would fetch through our own code and manage caching. Stricter, slower, more code.

**Storage.** In PostgreSQL, as locked in the roadmap: not on the server's disk as files, and no
object storage.

### 4.2 Data

**`identity.users`** gains `telegram_photo_url varchar(512) NULL`.
- Sign-in sets it from the signed `initData` on **every** sign-in, new user or existing, and sets it
  to `NULL` when Telegram sends no `photo_url` (the user hid their photo). This is new: today
  sign-in never updates an existing user's details. Name and username stay as they are.
- Accepted only when it is an absolute `https` URL no longer than 512 characters; anything else is
  stored as `NULL`, and sign-in still succeeds. It is signed by Telegram, so no host allow-list
  *(our call: Telegram has used more than one host for these)*.
- No backfill: existing users get theirs at their next app launch.

**`identity.avatars`**, a new table, one row per user at most:

| Column | Type | |
| --- | --- | --- |
| `id` | `uuid` PK | the address's id; new on every upload |
| `user_id` | `uuid` NOT NULL, unique, FK → `identity.users(id)` `ON DELETE CASCADE` | |
| `content` | `bytea` NOT NULL | the JPEG |
| `content_type` | `varchar(32)` NOT NULL | always `image/jpeg` today |
| `size_bytes` | `int` NOT NULL | |
| `width_px`, `height_px` | `int` NOT NULL | |
| `created_at` | `timestamptz` NOT NULL | |

- Kept off the user row, so loading a profile never reads image bytes. Whatever reads the profile
  reads only the avatar's metadata.
- Account deletion removes the avatar through the cascade (same schema, so a real foreign key is
  allowed). A test proves it.
- Replacing a photo deletes the old row and inserts the new one in one transaction; the old address
  then answers 404.
- Two uploads from the same user at the same moment must not fail with a 500 on the unique
  `user_id`: the later one wins, or the loser is retried once. *(Our call; builder check.)*
- Total size is not capped. At about 30 KB a photo, the server's limited free disk is a concern only
  near ten thousand users; HANDOFF records it as something to watch after release. Uploads are
  limited to 5 a minute per user, because each one also leaves dead rows and write-ahead log behind
  (architect review, 2026-12-21).

### 4.3 Endpoints

All three are new. Designed to the API conventions (`FILE-*`, `ERR-02`, `NUL-01`, `AUTH-03`).

**`PUT /api/me/avatar`** — upload or replace. Signed in.
- `multipart/form-data` with one part, `file`. (`FILE` upload table: a small file on its resource.)
- Limits, declared in the OpenAPI description and enforced (`FILE-02`): one file; at most
  **100 KB**; **JPEG only**; exactly **256 × 256** px. Loosening any of these later is compatible;
  tightening would not be, so it starts strict.
- Validated from the bytes (`FILE-07`), with our own small JPEG reader: it must start with the JPEG
  marker, have a baseline or progressive frame header, 1 or 3 colour components, and the declared
  width and height. The client's claimed content type is ignored.
- Before storing, the server drops the metadata segments (EXIF and the other `APP1`–`APP15` blocks,
  and comments), keeping the image data. A photo never carries the phone's GPS position to a future
  feed. *(Our call: canvas output has none, but a hand-made request could.)*
- 200 with the updated `ProfileResponse`, like `PUT /api/me/app-language`.
- Antiforgery is switched off on this endpoint (minimal APIs expect it for file uploads). The API
  authenticates with bearer tokens, never cookies, so there is no cross-site request to forge.
- Request size limit on the endpoint: 128 KB. Above Kestrel's limit the framework's bare 413
  answers, without an error code; that only happens to a client that ignored the declared limit.

**`DELETE /api/me/avatar`** — remove. Signed in.
- 200 with the updated `ProfileResponse` (the client needs the Telegram fallback back in one round
  trip). Removing when there is no uploaded photo is not an error: same 200 (idempotent).

**`GET /api/avatars/{avatarId}`** — the image. **No sign-in.**
- 200 `image/jpeg` with `Cache-Control: public, max-age=31536000, immutable` (`FILE-06`).
- 404 for an unknown id, a malformed id, or a replaced photo.
- Counted by the existing per-IP limiter for anonymous traffic (120 a minute); permanent caching
  keeps a later feed well inside it.

### 4.4 Profile response and errors

`ProfileResponse` gains a required, nullable `avatar` (`NUL-01`; additive, so older clients ignore
it):

```yaml
Avatar:
  required: [source, url, upload]
  properties:
    source: { $ref: AvatarSource }        # enum: Uploaded, Telegram  (MOD-01)
    url:    { type: string }              # what to display
    upload: { oneOf: [{ $ref: AvatarUpload }, { type: 'null' }] }   # set when source is Uploaded
AvatarUpload:                             # the FILE-03 file reference
  required: [id, url, fileName, contentType, sizeBytes]
  properties:
    id:          { type: string, format: uuid }
    url:         { type: string }         # /api/avatars/{id}
    fileName:    { type: string }         # "avatar.jpg"
    contentType: { type: string }         # "image/jpeg"
    sizeBytes:   { type: integer }
```

- `avatar` is `null` when there is neither an upload nor a Telegram photo: the client shows initials.
- The enum serialises like the API's other enums (PascalCase strings, as `WeightUnit` does).

New error codes, in the standard ProblemDetails envelope with `errorCode`:

| Code | Status | When |
| --- | --- | --- |
| `avatar.file_missing` | 400 | no `file` part |
| `avatar.too_large` | 413 | over 100 KB |
| `avatar.type_unsupported` | 415 | the bytes are not a supported JPEG |
| `avatar.dimensions_invalid` | 422 | not exactly 256 × 256 |

### 4.5 The client

- **Producing the upload.** The crop screen draws the circle's square from the original photo onto
  a 256 × 256 canvas and encodes JPEG at quality 0.85. If the result is over 100 KB it re-encodes at
  0.7, then 0.5, before giving up with the upload-failed message. Photos open through an `<img>`
  from an object URL, which applies the phone's orientation flag in current WebViews.
- **Crop maths** (cover scale, clamping, pinch about the fingers' midpoint, slider ↔ scale) lives in
  pure functions with their own unit tests; the component only wires pointer events to them.
- **Handing the picked file to the crop screen** stays in memory (a provider like
  `ProfileDraftProvider`); reloading on the crop screen returns to Profile.
- **Server state** goes through the typed API client and TanStack Query, as everything else: the
  upload and remove mutations write the returned profile into the profile query's cache.
- **Telegram's photo** is read from the server's profile, not from `initDataUnsafe`, so every
  screen and device agrees.
- **An `Avatar` component** (photo or initials, with the load-error fallback) is reusable by later
  screens. Initials: the first letter of the first name, upper-cased for the user's language, on a
  tint taken from the design tokens.
- **Mocks and screenshots.** New `?scenario=` values for an uploaded photo, a Telegram photo, no
  photo (initials) and the crop screen with a sample image, in uz/ru/en, light and dark. Listed in
  `clients/mini-app/README.md`.

### 4.6 Compatibility and release

- Everything is additive: a nullable column, a new table, new endpoints, a new response property.
- Deploy the API before or with the web image. The new client against an older API sees no `avatar`
  and shows initials; Change photo would fail with the upload-failed message.
- Both images are rebuilt; the API image carries the migration. Check the server's free disk before
  `docker load` (HANDOFF, Phase 1 release notes).
- After the change: `bash scripts/dump-openapi.sh` and `npm run api:types` (roadmap step 3).
- The phase changes the database and adds a public, unauthenticated endpoint, so it gets the
  read-only `architect` review after the whole-branch review (roadmap step 2).

## 5. Settled questions

### 5.1 Does Telegram's photo reach every launch?

Yes, since Bot API 8.0 (17 November 2024): "The field `photo_url` in the class `WebAppUser` is now
available to all Mini Apps, allowing them to access a user's profile photo if their privacy settings
allow for it." It arrives inside the signed `user` field of `initData`, so the server can trust it.

`getUserProfilePhotos` is dropped as a fallback: it would need the bot to download files through
URLs that contain the bot token, and it is not a way around a user who has hidden their photo.
Initials cover that case.

### 5.2 Endpoints

As in §4.3, under `FILE-01`–`FILE-09`: a small multipart upload on the resource (no presigned flow,
so `FILE-01`, `FILE-04` and `FILE-09` have nothing to document or clean up), limits declared and
enforced, a `FILE-03` file reference, a real content type on download.

## 6. Left to the builder

- Where the avatar lives in the Identity domain (its own aggregate and repository, or another
  shape), provided a profile load never reads the bytes and the module boundaries tests pass.
- How the JPEG reader and metadata stripping are organised, and the exact test images.
- The crop screen's markup, the overlay technique, and gesture details within §2.2.
- The initials tint palette, within the redesign's tokens, and the exact card spacing.
- Test coverage, following the project's existing tiers: the JPEG reader and crop maths as unit
  tests; upload, replace, remove, anonymous read, the Telegram link at sign-in (set, updated,
  cleared) and the account-deletion cascade as integration tests; the Profile card's fallback chain
  and the crop-to-upload flow as client tests with MSW. jsdom cannot encode a canvas, so the JPEG
  encoder is injected and stubbed in those tests.
