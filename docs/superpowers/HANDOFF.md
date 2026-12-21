# MyGym — handoff

**State as of 2026-12-21:** Phases 1 and 2 of the [roadmap](specs/2026-12-20-roadmap.md)
(languages and timezone; avatar) are approved by the owner and deployed together as `f3fec68`; see
[Phase 2](#phase-2-avatar-2026-12-21-deployed-2026-12-21) and
[Phase 1](#phase-1-languages-and-timezone-2026-12-20-deployed-2026-12-21). Still open: the owner's
real-phone check of the avatar upload, and Phase 1's re-seed of the program's Uzbek day labels.
The rest is as of 2026-12-08.
Sub-project 1 (the backend workout logger) and sub-project 2 (the Telegram Mini App client) are
implemented, and both have now met real infrastructure:

- the integration suite ran against PostgreSQL;
- CI passed every step for the first time;
- the whole stack (PostgreSQL, the API, and Caddy serving the Mini App) ran under Docker Compose,
  and the critical path passed a smoke test through it.

The bot now runs on the owner's server rather than the development machine; see
[the deployment](#deployment-on-the-owners-server). The pass inside real Telegram is under way. It
has found three defects so far, all fixed:

- the webhook rejected every real `/start`;
- profile saves failed without saying which value was wrong;
- a visit from a plain browser said only "Something went wrong".

This document records what is verified, what is not, and what to do next.

## Verification state — read this first

| | |
|---|---|
| **Backend, passing** | **315 tests**: 261 unit, architecture and API tests, plus **54 integration tests** against PostgreSQL 17 through Testcontainers. Clean build, 0 warnings |
| **Mini App, passing** | **345 tests**, typecheck clean, production build clean (2026-12-21, Phase 2) |
| **Backend, Phase 2** | **391 tests** passing (2026-12-21) |
| **Backend, Phase 1** | **329 tests** passing (2026-12-20, `9ff5f62`; the commits after it change only the client and docs). The row above is the 2026-12-08 count |
| **Local stack** | `docker compose up --build` runs PostgreSQL, the API and Caddy. Both images and the Caddyfile have run, and the critical path passed a smoke test through Caddy on one origin |
| **CI** | **Green for the first time.** All three jobs passed: 315/315 tests on `ubuntu-latest`, both Docker image builds, and the Caddyfile validation |
| **Deployed** | On the owner's server, behind its nginx, with the program seeded; see [the deployment](#deployment-on-the-owners-server). Switched over on 2026-12-10: the webhook and the menu button point at the server, and the owner opened the app from Telegram on Android against it. The development machine's stack is stopped. Runs `f3fec68` (Phases 1 and 2, 2026-12-21); see [what runs](#deployment-on-the-owners-server) |
| **Real device** | **In progress.** The owner has opened the app and browsed the program on Android. Three defects found and fixed: [the webhook rejected every real `/start`](#the-device-pass-the-webhook-rejected-every-real-start), [profile saves failed without saying why](#the-device-pass-profile-saves-failed-without-saying-why), and [a browser visit said only "Something went wrong"](#the-device-pass-a-browser-visit-said-only-something-went-wrong). The walk through a whole workout is pending |

Verified on the development machine (Windows 11, .NET SDK 10.0.301, Node 24.18, Docker 29.5.3 with
Compose v5.1.4) and in CI ([run 48016524003](https://github.com/akmalnodirov/MyGym/actions/runs/48016524003),
.NET SDK 10.0.404). The CI test report holds the same 315 results as the local run.

EF Core's InMemory provider is deliberately **not** used anywhere, because it ignores the unique
indexes the integration tests exist to prove. A green suite built on it would be worse than no
suite.

## Phase 2: avatar (2026-12-21): deployed 2026-12-21

[Spec](specs/2026-12-21-phase-2-avatar-design.md), [plan](plans/2026-12-21-phase-2-avatar.md);
commits `dca0c1d..fa83eca` on `main`.

What it is:
- a card at the top of Profile: the photo, the name, @username, **Change photo**, and **Remove**
  (shown only for an uploaded photo, no confirmation);
- the photo shown is the uploaded one, else the Telegram photo from `initData`'s `photo_url`
  (refreshed at every sign-in), else the first name's initial on a tinted circle; a link that fails
  to load falls back to the initial;
- **Change photo** opens a crop screen (`/profile/photo`): drag, pinch, a zoom slider and the wheel
  on desktop, zoom from "covers the circle" to 4×. Save is Telegram's Main button. The phone sends
  a 256 × 256 JPEG of at most 100 KB;
- `PUT`/`DELETE /api/me/avatar` (sign-in) and `GET /api/avatars/{id}` (anonymous, random id, cached
  for a year, `nosniff`, `CSP: sandbox`, `CORP: same-origin`). Photos live in `identity.avatars`
  (`bytea`); the JPEG is walked to the end, its metadata (EXIF, GPS, comments) stripped, and
  anything unusual refused (one frame, at most 32 scans, nothing after the end marker);
- uploads are limited to 5 a minute per user;
- the mock scenarios `avatar-uploaded`, `avatar-telegram`, `avatar-none` and `crop`.

**Verified.**
- Backend 391/391 (with Testcontainers PostgreSQL). Mini App `npm run verify` 345/345 and
  `npm run build` clean, with no mock code in the bundle. The OpenAPI contract is current.
- A fresh whole-branch review (opus): no critical issue. Its important finding (a second JPEG
  frame header passed) and three re-graded minors (the id carried the upload time, a transparent
  PNG turned black, a slow save or decode could pull the user off another screen) are fixed, each
  with a test that failed first.
- The architect: **APPROVED WITH SUGGESTIONS**. Its warning (no per-user upload limit on a nearly
  full disk) and two suggestions (cap scans; sandbox the public image) are fixed test-first.
  Its re-check of those fixes: **APPROVED WITH SUGGESTIONS**; the per-user limit runs once per
  request, keyed by user.
- Screenshots of the Profile card (uploaded, Telegram, none) and the crop screen in uz/ru/en,
  light and dark. **Approved by the owner** (2026-12-21), the crop screen's 280 px square included.
- Deployed 2026-12-21 as `f3fec68`; see [the release](#release-2026-12-21) below.

**Not verified: it has not run inside a Telegram client.** Two things need a real phone:
- an upload end to end: the tests use a jsdom stand-in for the multipart body, so only a real
  WebView proves the request the server receives;
- a very large photo (48 MP or more) on a low-end Android: the photo is decoded at full size before
  it is shrunk to 2048 px, which may exhaust memory there.

### Release 2026-12-21

The owner approved the screenshots and the deploy. One release carried Phases 1 and 2.
1. The server's disk had 20 GB free (60% used), no longer nearly full.
2. Both images were built on the development machine and tagged `f3fec68`. The API image is the
   first fresh API build on the server, so the runtime moved from .NET 10.0.12 to 10.0.16
   (follow-up 15). Before shipping, it booted against the local stack: both migrations applied,
   `/health` 200, an unknown photo 404, an unsigned upload 401.
3. A `pg_dump` of the live database went to `~/mygym-backups/` on the server first.
4. The API started alone. It applied `AddAppLanguage` and `AddAvatars`
   (`identity.__ef_migrations_history`), and `/health` answered 200. Then `web`. Compose's
   `depends_on` waits only for the API to start, not to be ready.
5. The public site serves the new bundle through nginx, and the API logged no errors.

**To roll back**, set `IMAGE_TAG=edbefe6` and run `docker compose up -d --no-build`: the old
images work with the new schema. Never run the migrations' `Down`; it drops the photos.

**Still to do:** Phase 1's own step, re-running `scripts/seed_program.py` for the Uzbek day labels,
waits for the owner's yes.

**Open, not blocking.**
- The upload's new 429 is not declared in OpenAPI, its description does not mention the limit, and
  no 429 from any limiter carries `Retry-After`, though the client already reads it (architect,
  `PERF-04`/`ERR-09`). Declare it, set `OnRejected`, and regenerate the contract.
- Splitting the app and the API across hostnames now needs the image's
  `Cross-Origin-Resource-Policy: same-origin` loosened as well as CORS, or every photo silently
  fails to load.
- Watch the `identity.avatars` table's size after release; total storage is not capped (about
  30 KB a user).
- The `errorCode` extension is not in the OpenAPI `ProblemDetails` schema, so the client tells the
  avatar errors apart by status (`ERR-02`). OpenAPI also lacks descriptions saying when `avatar` and
  `avatar.upload` are null (`NUL-02`, `MOD-05`), and the image GET declares no media type
  (`FILE-06`). Same root as Phase 1's `SPEC-08` item.
- Before the social layer shows one user's photo to another: content scanning (`FILE-07`), an
  allow-list JPEG reader instead of today's deny-list, and an absolute photo URL if a client ever
  runs on another origin.
- Deferred minors from the final review:
  - the photo's "Saved" notice is hidden while the settings form has unsaved edits;
  - the 2048 px cap is by the longest side, so a panorama keeps little height (soft at 4×);
  - the crop screen shows the photo only inside the 280 px square, not full-screen behind a dimmed
    overlay as the spec says; the owner approved it as it is;
  - `CropScreen`'s `encode` prop is unused now that the tests mock the module.
- Pre-existing, seen again: the Language-page test "choosing Русский…" fails about one run in five
  (Phase 1's unserialised language saves).

## Phase 1: languages and timezone (2026-12-20): deployed 2026-12-21

[Spec](specs/2026-12-20-phase-1-languages-timezone-design.md),
[plan](plans/2026-12-20-phase-1-languages-timezone.md); commits `76462cd..7cbfda1` on `main`.

What it is:
- the whole Mini App in Uzbek (the default), Russian and English, chosen on Profile → Language and
  saved on the server (`PUT /api/me/app-language`, `appLanguage` on the profile);
- exercise names in all three languages; Russian names are backfilled into the catalog on startup;
- Profile → Timezone: a searchable list of every standard zone with its UTC offset, and the phone's
  own zone suggested when it differs from the saved one;
- `?lang=uz|ru|en` on the mock scenarios (see `clients/mini-app/README.md`).

**Verified.**
- Backend 329/329 (with Testcontainers PostgreSQL). Mini App `npm run verify` 305/305 and
  `npm run build` clean. `npm run verify` is typecheck and tests only; the project has no lint.
- A fresh whole-branch review: no critical issue; two important ones fixed, each with a test that
  failed first (exercise names blanking after a language switch; `Array.at` on Profile).
- The architect: CHANGES REQUIRED, then **APPROVED** after the fix (the app went blank when the
  server sent no or an unknown `appLanguage`, as an older API would).
- All 418 zones the picker offers, including old names such as `Asia/Calcutta`, exist in the API
  image's `/usr/share/zoneinfo`.
- Screenshots of every changed screen in uz/ru/en, light and dark. Approved by the owner with
  Phase 2's (2026-12-21).
- Deployed 2026-12-21 with Phase 2 as `f3fec68`; see [its release](#release-2026-12-21). The
  re-seed below is still open.

**Spec change the owner should know about:** an invalid language value is rejected with 400 by the
host's validation, like `preferredUnit`, not with the domain's `profile.app_language_invalid`.

**Release.** Done with Phase 2's, 2026-12-21. Left: re-run `scripts/seed_program.py` on the server
for the Uzbek day labels (Yuqori tana, Oyoq + qorin, Butun tana); only with the owner's yes.

**Open, not blocking.**
- Pre-existing: `Array.prototype.at` in `historyFormat.ts` (History's month groups) and
  `SessionScreen.tsx` (which exercise opens first) breaks those screens on iOS 15.0–15.3.
- OpenAPI has no descriptions telling `appLanguage` (the chosen language) from `languageCode`
  (Telegram's); this needs XML docs or a schema transformer (API-conventions advisor, `SPEC-08`).
- `profile.app_language_invalid` cannot reach the client over the wire (see the spec change above).
- Deferred minors from the final review:
  - Profile's Save resets the draft in a `mutate()` callback, which is skipped if the user leaves
    Profile before the save lands;
  - language saves are not serialised, so a launch re-send and a later tap could land out of order;
  - the "language not saved" banner reads the mutation cache, which forgets the failure after
    about 5 minutes while the device stays unsynced;
  - unused catalogue keys `history.abandoned` and `launch.notInTelegram`;
  - `HasDefaultValue` on the enum may log an EF startup warning (unconfirmed);
  - UTC cannot be picked unless it is already saved (the browser's list has no UTC);
  - the picker builds about 420 date formatters when it opens, which may pause low-end Android;
  - `openapi.json`'s `servers[0].url` says 5299, from dumping on this PC's alternate port;
  - the test that no raw key or English word shows runs in Uzbek only and skips the Language and
    Timezone pages.

## The Mini App redesign (2026-12-19): deployed 2026-12-20

The Apple-like redesign ([spec](specs/2026-12-17-mini-app-redesign-design.md),
[plan](plans/2026-12-18-mini-app-redesign.md)) is implemented on `main`, commits `bcdcdc2..93a7443`.
It is frontend only: no API, contract or database change.

What it is:
- the app's own light and dark palette, following Telegram's dark-mode switch live;
- a tab bar (Today, History, Profile);
- a Today screen with one hero card (resume, done for today, today's workout, rest day) and the
  week's ring;
- grouped lists, a restyled session screen with a floating rest timer, and Profile as a settings
  page whose Save appears only when something changed.

**Verified.**
- `npm run verify`: 260/260. `npm run build` is clean, and the bundle holds no mock or fake code.
- Screenshots of every state in light and dark at 390×844, taken with the `?scenario=` mocks listed
  in `clients/mini-app/README.md`.
- A fresh whole-branch review found no critical issue. Its four important findings are fixed, each
  with a test that failed first:
  - a crash on Telegram 6.1–6.8 clients from the chrome colours;
  - grey-on-grey contrast below 4.5:1;
  - a late-Sunday workout missing from Monday's "Done for today";
  - a stale Today after Finish.
- The architect review: **APPROVED WITH SUGGESTIONS** (twice; the second time on its own follow-up).

**Not verified: it has not run inside a Telegram client.** Everything above comes from jsdom and
desktop-browser screenshots.

**Release.**
- 2026-12-20: the owner approved the screenshots, which show the weight unit as a styled dropdown,
  so it stays a dropdown rather than the spec's two-segment control.
- 2026-12-20: deployed as `edbefe6`, web image only (see [what runs](#deployment-on-the-owners-server)).
  The owner chose to skip the tunnel device check.

**Next.**
1. The owner checks it in Telegram. On iOS and Android, worth checking:
   - a theme switch mid-workout;
   - the header and bottom-bar tint;
   - the tab bar clearing the home indicator;
   - log a set, then Finish, which should land on "Done for today";
   - a profile save.
2. Then project 2: the Programs tab, with its own brainstorm.

**Behaviour changes to know about.**
- History and Profile are tab roots, so they have no Telegram Back button, and Android's hardware
  back closes the app from them.
- Switching tabs throws away unsaved Profile edits without asking.

**Left open.**
- Architect suggestions:
  - Today waits through the week query's retries, about 3.5 s, when `/sessions` fails;
  - `color-mix()` drops tinted fills on WebViews older than Safari 16.2 or Chrome 111;
  - Finish's broad invalidation causes one extra week request.
- Review minors:
  - the "Today" badge is missing from today's row on resume and done days;
  - "1 workouts this week";
  - the Profile draft is seeded only on first load, so a background refetch or "2.50" shows Save;
  - the rest pill jumps during the push-in;
  - the dev fake ignores later `prefers-color-scheme` changes;
  - the collapsed exercise summary has no unit.

**After it ships:** project 2, programs. Users pick a ready-made program or build their own,
ready-made first, in a Programs tab. It needs its own brainstorm and spec.

## What the first real runs found

### Integration tests: 52 of 54 passed on first contact

There were two failures. The code was wrong in one, the test in the other.

- **`IdentityPersistenceTests.A_telegram_account_can_only_be_linked_once`: the code was wrong.**
  - Every new `AppUser` shared one static `AthleteProfile.Default` instance, and its
    `LoadingIncrement` was one static `WeightIncrement.DefaultKg`.
  - Identity maps both as EF Core owned entities, which are tracked by reference. A second new user
    in the same `DbContext` therefore made `Add` throw.
  - Both statics now return a new instance on every access, as does `Weight.Zero`, the one other
    shared instance of an owned type. A domain test pins this without Docker.
  - The defect was latent: sign-in adds one user per request scope, so no endpoint could reach it.
- **`TrainingPersistenceTests.The_database_refuses_a_second_in_progress_session_for_the_same_athlete`:
  the test was wrong.**
  - It predated review fix I2, which turns the unique violation on
    `ix_sessions_user_id_in_progress` into `SessionAlreadyInProgressConflictException`.
  - The database refused the second session exactly as intended.
  - The test now expects the translated exception. That exception fires only for that exact index
    name, so a wrong or missing index still fails the test.

The two Npgsql message assertions (unique Telegram id, unique slug) passed unchanged. So did every
test this document used to single out:

- the critical path end to end, with preview warm-ups `[20, 40, 62.5]`;
- the preferred-unit change;
- all three `AccountDeletionTests`;
- both invariants the indexes enforce.

### CI had never run a test

Every CI run failed at its Test step:

- `global.json` selects Microsoft.Testing.Platform, which rejects VSTest's `--logger trx` with exit
  code 5.
- The API image build, the Caddyfile validation and the Mini App image build all come after that
  step, so none of them had ever run in CI either.

The step now uses xUnit's own `--report-xunit-trx`. The upload step fails if no report was written,
so a reporting regression cannot hide behind a green run.

### The stack had two deployment defects

- **PostgreSQL was published on every interface** (`5432:5432`), with the password that is in this
  public repository.
  - On a VPS, that puts the database on the internet. Docker's port publishing also bypasses host
    firewalls such as ufw.
  - It is now `127.0.0.1:${POSTGRES_HOST_PORT:-5432}`. The variable also moves it off 5432 where a
    native PostgreSQL already holds that port, as on the development machine.
- **The Caddyfile's cache headers did the opposite of what they said.**
  - `no-cache` never reached `/` or a client route, because Caddy runs `header` before `try_files`.
  - A missing hashed asset was answered with `index.html` under a year-long `immutable` header.
    After a deploy, that means a white screen that only clearing the webview's cache would undo.
  - Both are fixed. The missing-asset 404 now matches `not file`, so it no longer depends on block
    order. Before, a harmless-looking swap of two blocks answered every asset with 404, and
    `caddy validate` passed it (verified both ways).

An independent architecture review approved these fixes. All three of its suggestions were applied:
the block order, the upload guard, and `Weight.Zero`.

### The smoke test

Run through Caddy at `https://localhost`, against the composed stack:

- **Serving:**
  - `/` serves the Mini App with `no-cache`, and client routes fall back to `index.html`.
  - Hashed assets are `immutable`, and a missing asset is a 404.
  - `/health` and `/api/*` reach the API, and the API sends no CORS headers.
- **The critical path:**
  1. Sign in with signed `initData`; tampered `initData` is rejected.
  2. Start a day. A second start is refused with `409 session.already_in_progress`.
  3. Log three warm-ups and three working sets. A replayed `clientSetId` returns the original set and
     creates no phantom one.
  4. Complete the session. Anything after that gets `409 session.closed`.
  5. The next preview suggests the 80 kg actually lifted, with warm-ups `[20, 40, 62.5]`.
- **Seeding:** re-running `seed-program.sh` updated the same program rather than creating a second.

The same smoke test also passed in the mode the device pass below uses: `MYGYM_DOMAIN=:80`, plain
HTTP, and a made-up `*.trycloudflare.com` `Host` header.

### The device pass: the webhook rejected every real `/start`

The first real `/start` from Telegram got a 400, so the bot never answered with the Mini App
button.

- **Cause.** `Program.cs` registers a global `JsonStringEnumConverter` for the API's own enums.
  System.Text.Json ranks a converter registered in the options above the converters Telegram.Bot
  declares on its enum types, so binding `Update` through the host's options lost Telegram.Bot's
  snake_case enum handling.
  - `"private"` still parsed, case-insensitively.
  - `"bot_command"`, the entity type every real `/start` carries, did not.
- **Why the tests missed it.** `WebhookTests` used a hand-written update with no `entities`.
- **Fix.** The webhook now deserializes the body with Telegram.Bot's own `JsonBotAPI.Options`, and the
  API's JSON contract is untouched. It still answers 415 for a non-JSON body, 400 for malformed JSON
  and 413 over the 64 KiB limit, as model binding did.
- **The test** now posts an update shaped exactly like the one Telegram sent.

### The device pass: profile saves failed without saying why

The owner's first four profile saves all failed with 422, and the app gave no way to tell what to
change.

- **Cause.** A session length outside 20–240 minutes. The access log holds no request bodies, but
  each validation error has its own response size, and all four failures matched
  `profile.session_minutes_out_of_bounds` byte for byte.
  - The app's message, "That session length is out of range.", named no range.
  - It showed only in the banner above the form, out of view of the field.
- **Fix.** A rejected birth year or session length now names the range the API accepts, and every
  range-checked field shows its error next to the field, as the time zone already did.

### The device pass: a browser visit said only "Something went wrong"

The owner typed the site's address into a desktop browser and got "Something went wrong. Try
again.", with a retry that could never succeed.

- **Cause.** `index.html` loads Telegram's `telegram-web-app.js` in every browser. The script
  defines `window.Telegram.WebApp` outside Telegram too, with an empty `initData`.
  - The runtime's check for a missing object therefore never fired.
  - The app sent the empty `initData` to `/api/auth/telegram`, got a 400, and showed its generic
    error.
- **Fix.** `createRealRuntime` now treats an empty `initData` as a visit from outside Telegram. The
  app shows "Open MyGym from the bot in Telegram." before any request is made.
- **Launches from Telegram are unchanged.** An empty `initData` was already rejected by the API, and
  the new check reads the same value at the same moment.
- **Verified** on the live site in headless Edge: the message renders, and the server logged no
  sign-in request from that visit.

## Next: the Mini App on a real device

**The bot now runs on the owner's server.** These steps are how it was first brought up, through a
tunnel from the development machine, and they still work for a separate test bot. Never run them
with the production token: `set-webhook.sh` moves both the webhook and the menu button, so the live
bot would start answering from wherever the tunnel points.

Run everything from the repository root in **Git Bash**. Steps 1 and 2 need your Telegram account.
Step 3 opens a public tunnel to this machine.

**0. The stack is running.** `docker compose up -d --build`, with `.env` filled in from
`.env.example`. On the development machine it is stopped now that the server runs the bot.

**1. Create the bot.**

1. In Telegram, open [@BotFather](https://t.me/BotFather) and send `/newbot`.
2. Give it a display name, then a username ending in `bot`.
3. BotFather answers with a token shaped like `123456789:AA…`.

The token is a secret. It goes into `.env` as `TELEGRAM_BOT_TOKEN` and nowhere else: not in a
commit, not in a chat. Nothing else needs configuring in BotFather; step 6 sets the menu button.

**2. Get your numeric Telegram id.** Open [@userinfobot](https://t.me/userinfobot) and press Start;
it answers `Id: 123456789`. The program must be seeded under this id, or the Mini App signs you in
and finds nothing.

**3. Open a tunnel.** Telegram needs public HTTPS for both the Mini App and the webhook. Use a
Cloudflare quick tunnel:

- It needs no account, and it has a valid certificate on `*.trycloudflare.com`.
- It puts nothing in front of the page. ngrok's free tier serves an interstitial warning page
  first, which Telegram's webview would show instead of the app.

Then:

- Make Caddy answer any hostname over plain HTTP, since the tunnel terminates TLS. Set
  `MYGYM_DOMAIN=:80` in `.env`, then run `docker compose up -d web`.
- Start the tunnel in its own terminal, as a container on the compose network, so nothing has to be
  installed:

  ```bash
  docker run --rm --network mygym_default cloudflare/cloudflared:latest \
    tunnel --no-autoupdate --url http://web:80
  ```

  It prints `https://<random-words>.trycloudflare.com`; leave it running.
  - The network is `mygym_default` when the repository folder is `MyGym`; `docker network ls` shows
    it.
  - To use an installed copy instead: `winget install --id Cloudflare.cloudflared`, then
    `cloudflared tunnel --url http://localhost:80`.
- **The URL changes whenever the tunnel restarts.** Every new URL means redoing steps 4 and 6.

This exact tunnel command has not been run yet; it is the step that needs your go-ahead. The Caddy
mode it relies on has been verified, as described under the smoke test.

**4. Point the API at the real bot and the tunnel.**

1. In `.env`, set `TELEGRAM_BOT_TOKEN` to the token from step 1, and set
   `MINIAPP_URL=https://<random-words>.trycloudflare.com`.
2. Run `docker compose up -d api`.
3. Check `https://<random-words>.trycloudflare.com/health`; it should answer `{"status":"ok"}`.

**5. Seed the program under your id.**

```bash
( set -a; . <(tr -d '\r' < .env); set +a
  BOT_TOKEN="$TELEGRAM_BOT_TOKEN" TELEGRAM_USER_ID=<your id> FIRST_NAME=<your first name> \
    API_BASE_URL=http://localhost bash scripts/seed-program.sh )
```

- **Why the parentheses.** They keep the exported values out of your terminal. Docker Compose
  prefers shell variables over `.env`, so values left behind would silently override every later
  edit to `.env`, such as a new tunnel URL or the step 8 revert.
- **Why `tr`.** It strips Windows line endings, which a Windows editor adds to `.env` and which would
  otherwise end up inside every value.
- **The token.** It must be the one the API now has; a sign-in failure here means the two differ.
- **`FIRST_NAME`.** It matters more than it looks: sign-in never updates the name of an existing
  user, so the name the seed registers is the one that sticks.
- **Profile.** Add `SET_PROFILE=1 BODYWEIGHT=<kg>` to fill in the profile too (`scripts/README.md`).

There is deliberately no authoring UI in v1 (Mini App design spec §1). The script goes through the
public API with a properly signed `initData`, resolves catalog slugs to ids, and activates the
program. Re-running it updates the program in place, so editing
`scripts/programs/akmal-3day.json` and running again is the edit loop.
`tests/MyGym.Modules.Training.Domain.Tests/SeedProgramFileTests.cs` validates the file without a
server.

**6. Register the webhook and the menu button.**

```bash
( set -a; . <(tr -d '\r' < .env); set +a
  BOT_TOKEN="$TELEGRAM_BOT_TOKEN" PUBLIC_URL="$MINIAPP_URL" \
    WEBHOOK_SECRET="$TELEGRAM_WEBHOOK_SECRET" bash scripts/set-webhook.sh )
```

- `.env` already holds a generated `TELEGRAM_WEBHOOK_SECRET`, and the API was started with it.
  Passing it here keeps the two in step.
- The script registers `<tunnel>/api/telegram/webhook` and points the chat menu button at the Mini
  App.
- It then reads the registration back. `last_error_message` should be empty.
- It registers with `drop_pending_updates`, so a `/start` sent before this step never gets an
  answer. Send `/start` again afterwards.

**7. Walk the critical path in Telegram.**

1. Send `/start` to the bot and tap its MyGym button, or use the menu button by the message box.
2. Sign-in is automatic.
3. Pick today, start, log a set, and finish.

The program schedules Monday, Wednesday and Friday. On any other day the app lists all three and you
choose.

Things most likely to differ from the fake runtime:

- `initData` validation against the real token;
- the Main and Back buttons' look and order;
- the viewport with the keyboard open;
- the closing confirmation on a swipe-down mid-workout.

Expected on the first session: warm-ups read `0kg`, because there is no earlier working weight to
take percentages of (follow-up 18).

**8. Afterwards**, for a test bot only. With the production token, deleting the webhook would take
the live bot down.

1. Ctrl+C stops the tunnel.
2. Delete the webhook, so Telegram stops retrying a URL that no longer exists:

   ```bash
   ( set -a; . <(tr -d '\r' < .env); set +a
     BOT_TOKEN="$TELEGRAM_BOT_TOKEN" bash scripts/set-webhook.sh --delete )
   ```

3. Set `MYGYM_DOMAIN=` back to empty and run `docker compose up -d web` to return to
   `https://localhost`.
4. `docker compose down` stops the stack and keeps the database. `docker compose down -v` deletes it.

## After the device pass

In this order. The numbers refer to the follow-up list below.

1. **The application test tier** (10): the highest-value gap.
2. **Hardening:**
   - the token-version or `deleted_at` check (1);
   - structured logging plus a client-error endpoint (2);
   - refresh-token hygiene (3);
   - a readiness check that tests PostgreSQL, with compose healthchecks (5).
3. **Spec and quality gaps:**
   - the exercise filters (9);
   - paging for the catalog (12);
   - the missing set and mixed-unit tests (14).
4. **Housekeeping:**
   - stop tracking `scripts/__pycache__/seed_program.cpython-312.pyc` and ignore `__pycache__/`;
   - decide on the SDK pin (15).

Not now: the progress engine, the social layer, the AI coach, and the program authoring UI (11).

## Deployment on the owner's server

The bot runs on a shared Debian server that hosts the owner's other apps. Its address and account
are recorded outside this public repository.

**Request path.** The host's nginx terminates TLS (certbot) and proxies the whole site to
`127.0.0.1:3097`. From there the request goes to `web` (Caddy, `MYGYM_DOMAIN=:80`), then the API,
then PostgreSQL, which is not published to the host.

**What is in `~/mygym`.** A clone of this repository, plus four files that are not in it:

- `docker-compose.override.yml`, which:
  - restarts every service with Docker;
  - caps each container's logs at three 10 MB files;
  - publishes only the loopback port;
  - removes `build`, so nothing is ever built on the shared host;
  - takes the PostgreSQL password from `.env`;
  - pins both images to `IMAGE_TAG`.
- `nginx-mygym.conf`, the site.
- `root-setup.sh`, which the owner runs once as root: the deploy account's sudo allows only a
  few service restarts, so `sudo` refuses it. It installs the site and gets the certificate,
  changes nothing else on the host, and is safe to run again.
- `.env`, chmod 600, with its own webhook secret, JWT key and database password. Only the bot
  token is shared with the development machine.

**Updating.** Build on the development machine and copy the images over. The server has little
spare memory, and other apps need it.

1. `docker compose build api web`, then tag both images with the commit.
2. `docker save mygym-api:<tag> mygym-web:<tag> | gzip | ssh <server> 'gunzip | docker load'`.
3. On the server, in `~/mygym`:
   - `git pull`, because Caddy reads the Caddyfile from the clone;
   - set `IMAGE_TAG=<tag>` in `.env`;
   - run `docker compose up -d --no-build`.

**Rebuild only what changed.** The base images float (`dotnet/aspnet:10.0`, `caddy:2-alpine`,
`node:22-alpine`), so a rebuild with no code change can still ship a new runtime.

- When only the Mini App changed, ship only the web image.
- Re-tag the running API image with the new commit on the server
  (`docker tag mygym-api:<old> mygym-api:<new>`) before setting `IMAGE_TAG`.

**What runs** (2026-12-21):

- `IMAGE_TAG=f3fec68`: both images are fresh builds of Phases 1 and 2, made on the development
  machine. The API is on .NET 10.0.16.
- The API logs `libgssapi_krb5.so.2: cannot open shared object file` at start, as every earlier
  image did. The app serves normally; it looks like Npgsql probing for Kerberos, which this setup
  does not use.
- The `edbefe6` images (the redesign, .NET 10.0.12) stay loaded for a rollback: set
  `IMAGE_TAG=edbefe6`, then run `docker compose up -d --no-build`. They work with the new schema.
- A database dump taken just before the release is in `~/mygym-backups/` (chmod 600).
- The server's disk has 20 GB free (60% used, 2026-12-21). The older `f8b4288`, `ac5b754` and
  `71531a2` images are still loaded and could go.

**The webhook.** It is registered from the server, so its secret never leaves it:

```bash
( set -a; . ./.env; set +a
  BOT_TOKEN="$TELEGRAM_BOT_TOKEN" PUBLIC_URL="$MINIAPP_URL" WEBHOOK_SECRET="$TELEGRAM_WEBHOOK_SECRET" \
  python3 scripts/set_webhook.py )
```

## Notes for the development machine

- **The stack is stopped** since the switch to the server on 2026-12-10. `docker compose down` kept
  its volumes. At the switch, its data matched the server's except for three local test accounts.
- **Port 5432** belongs to a native PostgreSQL, so `.env` sets `POSTGRES_HOST_PORT=55432`.
- **Port 5199** belongs to another local service, and both `dump-openapi.sh` and `seed-program.sh`
  default to it.
  - Run `OPENAPI_PORT=5299 bash scripts/dump-openapi.sh clients/mini-app/openapi.json`.
  - Then restore the `servers` URL the script writes, which records the port it ran on.
  - Always pass `API_BASE_URL` to the seed script.
- **`https://localhost` uses Caddy's local CA.**
  - Copy it out with `docker compose cp web:/data/caddy/pki/authorities/local/root.crt <file>`.
  - Python takes it as `SSL_CERT_FILE=<file>`.
  - Git Bash's curl needs `--cacert <file> --ssl-no-revoke`, because Schannel cannot check
    revocation for a local CA.
- **Git Bash rewrites container paths** such as `/etc/caddy/Caddyfile` into Windows paths. Prefix
  such `docker` commands with `MSYS_NO_PATHCONV=1`.

## Known follow-up work

Deliberately deferred, recorded rather than forgotten.

### Before a public launch

1. **Token denylist or version claim.** A deleted account's 15-minute access token is still
   cryptographically valid.
   - Write paths that create data now check the user exists.
   - The durable fix is a `deleted_at`/token-version check in `OnTokenValidated`.
2. **Structured logging.** There is no `ILogger` use anywhere in the backend: no log statement, no
   PII redaction policy, no OTel service name, no DB instrumentation.
   - Every 500 surfaces as an anonymous framework-logged exception, with no error code and no
     correlation id.
   - The Mini App has the matching gap. Render errors reach only the browser console, because there
     is no client-error endpoint to send them to.
3. **Refresh-token hygiene.** There is no reuse detection, no absolute session lifetime (each
   rotation grants a fresh 30 days), and expired rows are never pruned.
   - **The Mini App makes this grow faster than originally expected.** It holds no tokens across
     launches by design, so every app open exchanges `initData` and issues a new `refresh_tokens`
     row.
4. **CORS.** Resolved as "not needed", and now verified: Caddy serves the Mini App and the API on
   one origin, and the API sends no CORS headers. It becomes an immediate blocker if the two are
   ever split across origins.
5. **Readiness probe.** `/health` does not check PostgreSQL, and nothing consumes it. The API image
   has no `HEALTHCHECK`, and its compose service has no healthcheck; only PostgreSQL has one.
6. **HSTS.**
   - The Caddyfile exists and serves the Mini App and the API on one origin; it has been run and
     smoke-tested.
   - What it lacks is HSTS. Caddy never sends `Strict-Transport-Security` on its own; the Caddyfile
     used to claim it did.
   - Add the header once `MYGYM_DOMAIN` is a real domain, and confirm it with `curl -I`.
7. **Client IPs behind a tunnel or CDN.**
   - Without `trusted_proxies`, Caddy replaces `X-Forwarded-For` with its direct peer.
   - Behind cloudflared, every user therefore arrives as the tunnel's address, and the pre-auth
     limiter (120 requests a minute per IP) throttles them all as one.
   - This is harmless for a single-user device pass. Before real use behind Cloudflare, set Caddy's
     `trusted_proxies` and `client_ip_headers CF-Connecting-IP`.
   - **The server deployment has the same gap, and more exposure.**
     - Caddy sees nginx, by way of the Docker gateway, as every client, so all of `/api/*`,
       Telegram's webhook included, shares one bucket.
     - The fixed public hostname will draw scanners, and one could get the owner 429s for up to a
       minute.
     - The fix needs both Caddy's `trusted_proxies` and `ForwardLimit = 2` on the API's
       forwarded-headers options, since two proxies now sit in front of it.
     - A per-IP `limit_req` in the nginx site would cover it on the server alone.
   - Profile photos (`GET /api/avatars/{id}`) count against the same per-IP bucket. One screen
     shows one photo today; a feed of other users' photos would spend the bucket much faster.
8. **The PostgreSQL password is in the repository.** `docker-compose.yml` hard-codes it, and the
   repository is public.
   - Binding to loopback removed the exposure.
   - Before any deployment whose data matters, move it into `.env`, for both `POSTGRES_PASSWORD` and
     the API's connection string.
   - The server deployment already does this in its own override file. The repository's default
     is unchanged.

### Missing against the specs

9. **`GET /api/exercises?muscle=&equipment=`.** Backend spec §7 specifies both filters, and neither
   exists.
   - The `integer[]` muscle storage was chosen for them and is unused.
   - v1 of the Mini App only needs id→name, so this does not block, but an authoring UI will need
     it.
10. **An application test tier.** Backend spec §12 and its plan both name
    `MyGym.Modules.*.Application.Tests`; it was never created.
    - **Three of the four Critical defects found in the backend's final review lived in that layer**,
      the only layer with no verified tests.
    - This remains the single highest-value gap on this list.
11. **Program authoring UI.** Deliberately out of scope for Mini App v1; the program is seeded
    through the API. This is the next obvious piece of client work.

### Quality, not correctness

12. **Catalog search projects client-side.** It loads up to 100 full aggregates and then maps them
    in memory, with a hard `Take(100)` and no paging.
13. **`RevisionNumber` jumps by tens per logical edit**, because `PUT` bumps it once per day and per
    prescription. It is monotonic and traceable, but meaningless as a counter. The Mini App displays
    it nowhere, for that reason.
14. **Missing test coverage.**
    - There is no mixed-unit test for the top-working-weight query.
    - Nothing covers `PATCH`/`DELETE` on a logged set from the API side. The Mini App does not call
      either endpoint in v1.
15. **`global.json` has no SDK pin.** CI floats on `10.0.x` (it got 10.0.404), and the Dockerfile on
    `sdk:10.0`.
    - The plan's `10.0.303` would fail as a strict pin both here (10.0.301) and in CI.
    - Suggested, not applied: `"sdk": { "version": "10.0.301", "rollForward": "latestFeature" }`,
      which accepts any newer 10.0 SDK. Optionally point `setup-dotnet` at it with
      `global-json-file`.
    - **The base images float too.** Two builds two days apart moved the API from .NET 10.0.12 to
      10.0.16 with no code change.
      - The live API runs 10.0.12.
      - Rolling out 10.0.16 is its own release: rebuild the API image, run the suites, deploy,
        verify.
16. **Mini App writes do not survive a cold start.** A failed set retries while the app is open, but
    is not persisted to disk. The `clientSetId` idempotency key makes durable queueing a later
    addition rather than a rewrite.
17. **No end-to-end browser tier for the Mini App.** It would test the fake Telegram runtime rather
    than Telegram; the real verification is the device pass above.

### Found by the first real runs

18. **First-session warm-ups read 0 kg.** With no earlier working weight, the preview computes
    warm-ups from zero (`Programs/ProgramQueries.cs:78`), so a first session shows warm-up rows of
    `0kg`. Hiding them or deriving them from the prescription is a product decision.
19. **The OpenAPI document says 200 where eight command endpoints return 204.**
    - The endpoints are `DELETE /api/me`, `DELETE /api/programs/{id}`, `.../activate`,
      `.../visibility`, `PATCH` and `DELETE` on a logged set, `.../complete` and `.../abandon`.
    - The client treats 204 as success, so nothing breaks today.
    - The fix is to declare `Produces(StatusCodes.Status204NoContent)` on them and regenerate the
      contract.
20. **A first sign-in race returns 500.** `AuthenticateWithTelegram` looks the user up and then
    inserts.
    - Two simultaneous first sign-ins for one Telegram id (the app opened twice at once) both
      insert.
    - The unique index rejects the second, but Identity, unlike Training's `SaveChangesAsync`, does
      not translate the violation. The loser gets a 500 instead of a retry.
21. **A local `dotnet run` drifts from the compose stack.**
    - `appsettings.json` uses a different database password from `docker-compose.yml`.
    - `launchSettings.json` listens on 5104, while the Vite proxy, `seed_program.py` and the docs
      assume 5199.
    - Running the API outside Docker therefore needs overrides for both.
22. **Training's unique-violation translation loses stack traces.** Its fallback
    (`TrainingDbContext.cs:44`, `_ => ex`) rethrows the caught exception object, which resets the
    stack trace of any other database error. An exception filter per known constraint would let
    everything else propagate untouched.
23. **CI's actions target the deprecated Node 20 runtime.** GitHub now forces `checkout`,
    `setup-dotnet` and `upload-artifact` v4 onto Node 24, with a warning; move them to their current
    major versions.
24. **Nothing comes back after a reboot.** No service in `docker-compose.yml` sets a `restart`
    policy, so after the host or the Docker daemon restarts, the database, API and Caddy all stay
    down until someone runs `docker compose up -d` again. On a server that means the bot goes silent
    after every reboot. `restart: unless-stopped` on all three would fix it. The quick tunnel used
    for the device pass is no better: it runs with `--rm`, and a new one gets a new address.
    - The server deployment sets the restart policies in its own override file, so this matters
      for any other deployment of the repository as it stands.
25. **The production data has one copy.** The database lives in one Docker volume on a shared
    host, with no backup. Schedule a nightly `pg_dump` that is copied off the host.
26. **Caddy logs the webhook secret.**
    - The access log records every request header, `X-Telegram-Bot-Api-Secret-Token` included,
      and Caddy redacts only `Authorization`- and `Cookie`-type headers by default.
    - On the server only the `docker` group can read the logs, and it can read the secret from
      `docker inspect` anyway.
    - Still, drop the header with a log filter in the Caddyfile.
27. **The server's clock is not kept in sync.**
    - Sign-in rejects an `initData` stamped more than a minute ahead of the server's clock. Once
      the server falls a minute behind, every Mini App sign-in fails while `/start` and `/health`
      keep working, so it would look like an app bug.
    - The server runs no NTP client. It was 2 s off on 2026-12-08 and 1 s off on 2026-12-10.
    - Installing `systemd-timesyncd` there would also upgrade systemd and six related packages,
      because the host is behind on updates. That is maintenance of a shared host, so it is the
      owner's decision; it was kept out of `root-setup.sh` deliberately.
28. **Fixed in `f8b4288`.** Opened outside Telegram, the app said only "Something went wrong. Try
    again."; see [the device pass](#the-device-pass-a-browser-visit-said-only-something-went-wrong).
29. **The Mini App's image build can read local `.env` files.**
    - `clients/mini-app/.dockerignore` excludes only `node_modules/`, `dist/` and `.git/`.
    - `vite build` reads `.env`, `.env.local` and `.env.production*`. A local file holding
      `VITE_DEV_BOT_TOKEN` would put a bot token into the public bundle.
    - None exists today: the README sets these variables on the command line.
    - Add `.env*` to that `.dockerignore`.
30. **Two leftovers of the belief that the SDK object exists only inside Telegram.**
    - The missing-SDK error still shows the `VITE_TELEGRAM_FAKE=1` hint in production. A visitor
      sees it if telegram.org's script fails to load.
    - The header comment of `src/telegram/runtime.ts` still states the old belief.

Roughly 23 further minor backend findings are triaged and recorded in the ledger at
`.superpowers/sdd/2026-11-21-workout-logger-backend/progress.md`.

## What exists

**Backend.** Three bounded contexts (Identity, ExerciseCatalog and Training), each with Domain,
Application, Infrastructure and Contracts projects, and an API host.

- 34 architecture tests make the module boundaries a property the build enforces rather than a
  claim.
- 25 endpoints across `/api/auth`, `/api/me`, `/api/programs`, `/api/exercises` and `/api/sessions`,
  plus `/health` and a Telegram webhook.

The backend spec carries an **Amendments** section recording three places where implementation
proved the document wrong:

- the warm-up rounding direction;
- the placement of the one-session-per-athlete invariant;
- 403 versus 404 for ownership failures.

**Contract.** The API publishes an OpenAPI document in Development at `/openapi/v1.json`, and
`scripts/dump-openapi.sh` writes it with no database required. `clients/mini-app/openapi.json` and
`clients/mini-app/src/api/generated.ts` are committed copies, and a CI job fails if either goes
stale.

**Mini App.** Vite + React 19 + TypeScript, TanStack Query for all server state, five screens, and
no hand-written API types. See `clients/mini-app/README.md` for the architecture and the three
things worth knowing before changing it.

**Deployment.** `docker-compose.yml` runs PostgreSQL 17, the API image, and Caddy, which serves the
built Mini App and proxies `/api` and `/health` on one origin. All three have run locally, and both
images build in CI.

## Next sub-projects

Unchanged: progress engine → social layer → AI coach, in that order, each with its own spec, plan
and implementation cycle. The logger should be used for a few weeks of real training first; that is
what validates the data model while changing it is still cheap.
