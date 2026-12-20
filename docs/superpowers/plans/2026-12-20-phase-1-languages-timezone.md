# Phase 1: Languages and Timezone Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Mini App in Uzbek (default), Russian or English, chosen in Profile and saved on the server, with exercise names, dates and plurals in that language; and the timezone picked from a searchable list.

**Architecture:**
- **Server.** A new `AppLanguage` on `AppUser`, stored in `users.app_language`, returned in
  `ProfileResponse` and set by `PUT /api/me/app-language`. The catalog seeder backfills Russian
  exercise names.
- **Client.** A dependency-free `src/i18n/` (typed catalogues, `I18nProvider`, `useT()`) sits above
  `AuthProvider`. Every string and `Intl` call goes through it.
- **Profile.** Its draft moves to a provider above the router, so the new `/profile/language` and
  `/profile/timezone` pages don't lose it.

**Tech Stack:** .NET 10 / EF Core / PostgreSQL (Testcontainers), React 19, react-router 8, TanStack Query 5, vitest + Testing Library + MSW.

**Spec:** `docs/superpowers/specs/2026-12-20-phase-1-languages-timezone-design.md` (roadmap: `docs/superpowers/specs/2026-12-20-roadmap.md`)

## Global Constraints

- Languages: `Uzbek = 1`, `Russian = 2`, `English = 3`. Wire strings are `"Uzbek"`, `"Russian"` and
  `"English"`; client locales are `uz`, `ru` and `en`. **Uzbek is the default** everywhere, existing
  users included.
- Uzbek text uses the Latin alphabet and the plain ASCII apostrophe (`O'zbekcha`).
- Language names are always shown in their own language: `O'zbekcha`, `Русский`, `English`.
- `localStorage` keys: `mygym.appLanguage` (`uz|ru|en`) and `mygym.appLanguageUnsynced` (`"1"` when
  set).
- No new npm or NuGet package. Never the EF Core InMemory provider. The architecture tests stay
  green.
- The migration is additive only. `PATCH /api/me` keeps its contract and never changes the language.
- After the API change: `bash scripts/dump-openapi.sh` (repo root), then `npm run api:types` in
  `clients/mini-app`.
- Conventional commits on `main`, with no attribution. Check `git var GIT_AUTHOR_IDENT` before each
  commit.
- Test commands:
  - backend: `dotnet test` from the repo root (needs Docker for Testcontainers);
  - client: `npm run verify` in `clients/mini-app`.

## Review Focus

1. **A language switch while a workout is open.** The Main Button text, the rest pill and the set
   rows re-render in the new language, and no pending set or rest timer is lost. (Task 7 test.)
2. **The device's unsynced choice disagrees with the server** (English unsynced, server Russian).
   English stays, and is re-sent after sign-in. (Task 5 test.)
3. **A saved timezone missing from the list** (`UTC`, or a legacy alias such as `Asia/Calcutta`).
   It is shown as the current value and Save still works. (Task 8 test.)
4. **An old WebView with no `Intl.supportedValuesOf`**, or no `shortOffset` time-zone name. The
   picker still lists zones, with offsets. (Task 8 test.)
5. **An exercise with no Russian name.** The English name shows, never a blank. (Task 3 test,
   through `NameFor`.)

---

### Task 1: Domain — `AppLanguage` on the user, and missing exercise names

**Files:**
- Create: `src/Modules/Identity/MyGym.Modules.Identity.Domain/AppLanguage.cs`
- Modify: `src/Modules/Identity/MyGym.Modules.Identity.Domain/AppUser.cs`, `IdentityErrors.cs`
- Modify: `src/Modules/ExerciseCatalog/MyGym.Modules.ExerciseCatalog.Domain/Exercise.cs`
- Test: `tests/MyGym.Modules.Identity.Domain.Tests/AppLanguageTests.cs`, `tests/MyGym.Modules.ExerciseCatalog.Domain.Tests/ExerciseNameBackfillTests.cs`

**Interfaces:**
- Produces:
  - `public enum AppLanguage { Uzbek = 1, Russian = 2, English = 3 }` in namespace
    `MyGym.Modules.Identity.Domain`;
  - `AppUser.AppLanguage { get; private set; }`, which is `AppLanguage.Uzbek` on `Register`;
  - `Result AppUser.ChangeAppLanguage(AppLanguage language)`, which fails with
    `IdentityErrors.AppLanguageInvalid = "profile.app_language_invalid"` when the value is not
    defined;
  - `bool Exercise.AddMissingName(ExerciseName name)`, which adds the name only when no name with
    that language code exists, and returns whether it added one.

- [ ] **Step 1: Write the failing tests.**
  - `A_new_user_speaks_Uzbek`: `Register(...)` gives `AppLanguage.Uzbek`.
  - `Changing_the_language_stores_it`: `ChangeAppLanguage(Russian)` succeeds and sets it.
  - `An_undefined_language_is_rejected`: `ChangeAppLanguage((AppLanguage)99)` fails with
    `"profile.app_language_invalid"`, and the language is unchanged.
  - `A_missing_name_is_added`: an exercise with `en` and `uz` names gets `ru`. The call returns
    `true`, and `NameFor("ru")` is the Russian name.
  - `An_existing_name_is_never_overwritten`: `AddMissingName(uz "Other")` returns `false`, and
    `NameFor("uz")` is unchanged.
- [ ] **Step 2: Run them.**
  - Run: `dotnet test tests/MyGym.Modules.Identity.Domain.Tests tests/MyGym.Modules.ExerciseCatalog.Domain.Tests`
  - Expected: compile failure (the members don't exist).
- [ ] **Step 3: Implement the members above.** `AppLanguage` is set in the private constructor.
- [ ] **Step 4: Run them again.** Expected: PASS.
- [ ] **Step 5: Commit.**
  `feat(identity): app language on the user; feat(catalog): add missing exercise names`. It can be
  two commits.

### Task 2: Persistence and API — store, return and set the language

**Files:**
- Modify:
  - `src/Modules/Identity/MyGym.Modules.Identity.Infrastructure/AppUserConfiguration.cs`
  - `src/Modules/Identity/MyGym.Modules.Identity.Application/Profile.cs`
  - `src/Host/MyGym.Api/Endpoints/ProfileEndpoints.cs`
  - `src/Host/MyGym.Api/Program.cs` (DI)
- Create: an Identity migration `AddAppLanguage`, generated with `dotnet ef migrations add` the
  way the existing Identity migrations were.
- Modify (generated): `clients/mini-app/openapi.json`, `clients/mini-app/src/api/generated.ts`
- Test: `tests/MyGym.IntegrationTests/ProfileEndpointTests.cs`

**Interfaces:**
- Consumes: Task 1's `AppLanguage` and `ChangeAppLanguage`.
- Produces:
  - Column `users.app_language`: `int`, not null, default `1`. It is mapped with
    `HasConversion<int>()` and `HasDefaultValue(AppLanguage.Uzbek)`.
  - `ProfileResponse` gains `AppLanguage AppLanguage`, appended as the last positional parameter.
  - `public sealed record SetAppLanguageCommand(UserId UserId, AppLanguage AppLanguage)` and
    `SetAppLanguageCommandHandler : ICommandHandler<SetAppLanguageCommand, ProfileResponse>`, in
    `Profile.cs`.
  - The endpoint:
    - `group.MapPut("/app-language", …)` with
      `public sealed record SetAppLanguageRequest([EnumDataType(typeof(AppLanguage))] AppLanguage AppLanguage)`;
    - `.Produces<ProfileResponse>()`;
    - `RequestSizeLimitAttribute(1024)`.
  - Wire: `PUT /api/me/app-language` `{ "appLanguage": "Russian" }` → `200` `ProfileResponse`.

- [ ] **Step 1: Write the failing integration tests** in `ProfileEndpointTests`. Add `AppLanguage`
  (string) to `ProfilePayload`.
  - `A_new_user_reads_as_Uzbek`: `GET /api/me` → `appLanguage == "Uzbek"`.
  - `The_language_can_be_set_and_read_back`: `PUT /api/me/app-language` with `{appLanguage:"Russian"}`
    → 200, and the body's `appLanguage == "Russian"`. A later `GET` agrees.
  - `Saving_the_profile_does_not_change_the_language`: set `English`, then `PATCH /api/me` with a
    valid profile → `GET` still `English`.
  - `An_undefined_language_number_is_rejected`: `PUT` with `{appLanguage: 99}` → `422` with
    `errorCode == "profile.app_language_invalid"`.
    - If the host's `[EnumDataType]` rejects it first, assert the status and code it actually returns
      for an out-of-range `preferredUnit` today, and record a ruling.
  - `An_unknown_language_name_is_rejected`: `{appLanguage:"French"}` → not 200 and not 500. Pin
    the exact status the binder gives (expected 400).
- [ ] **Step 2: Run them.**
  - Run: `dotnet test tests/MyGym.IntegrationTests --filter ProfileEndpointTests`
  - Expected: FAIL (404 on the PUT, and no `appLanguage`).
- [ ] **Step 3: Implement.**
  - The configuration, the migration, `ProfileResponse.From` and the handler.
  - The handler loads the user (`UserNotFound` as `GetProfile` does), calls `ChangeAppLanguage`,
    saves through `IIdentityUnitOfWork`, and returns `ProfileResponse.From(user)`.
  - Then the endpoint and its DI registration, next to `UpdateProfileCommand`'s.
- [ ] **Step 4: Run all the backend tests.** Run `dotnet test`. Expected: all pass, including the
  architecture tests.
- [ ] **Step 5: Regenerate the contract.** From the repo root run `bash scripts/dump-openapi.sh`,
  then `npm run api:types` in `clients/mini-app`.
  - Expected: `ProfileResponse.appLanguage` is required, and `AppLanguage` is
    `"Uzbek" | "Russian" | "English"`.
  - `npm run verify` passes. Fix any fixture in `test/msw/fixtures.ts` the new required field
    breaks, with `appLanguage: "Uzbek"`.
- [ ] **Step 6: Commit.** `feat(api): app language on the profile, PUT /api/me/app-language`

### Task 3: Russian exercise names, backfilled into the live catalog

**Files:**
- Modify: `src/Modules/ExerciseCatalog/MyGym.Modules.ExerciseCatalog.Domain/CatalogSeed.cs`, `src/Modules/ExerciseCatalog/MyGym.Modules.ExerciseCatalog.Infrastructure/CatalogSeeder.cs`
- Test: `tests/MyGym.IntegrationTests/CatalogPersistenceTests.cs`, and the domain test project for the seed itself

**Interfaces:**
- Consumes: Task 1's `Exercise.AddMissingName`.
- Produces:
  - Every one of the 26 seed exercises has `en`, `uz` and `ru` names.
    `Make(...)` gains a `string ru` parameter after `uz`, and a private `Ru(string)` helper.
  - `CatalogSeeder.SeedAsync` also calls `AddMissingName` for every seed name on every existing
    exercise matched by slug, and saves once.

- [ ] **Step 1: Write the failing tests.**
  - Domain: `Every_seed_exercise_is_named_in_all_three_languages`. Each seed exercise has a non-empty
    `NameFor` result for `en`, `uz` and `ru`, and the `ru` value differs from the `en` one.
  - Integration: `Seeding_adds_Russian_names_to_an_existing_catalog`.
    - Insert one seed exercise built with only `en` and `uz` names, as the live database has. Then run
      `SeedAsync`.
    - That exercise now has a `ru` name, and its `uz` name is unchanged.
  - Integration: `Seeding_twice_adds_no_duplicate_names`. Run `SeedAsync` twice; every exercise has
    exactly one name per language.
  - Integration: `A_language_without_a_name_falls_back_to_English` (Review Focus 5). Use
    `SearchAsync(null, "ru", ct)` on an exercise inserted with `en` and `uz` names only, without
    reseeding; it returns the English name.
- [ ] **Step 2: Run them.**
  - Run: `dotnet test --filter "Catalog"`
  - Expected: FAIL (no `ru` names; the seeder never touches existing exercises).
- [ ] **Step 3: Implement.** Write the 26 Russian names: the usual gym Russian, e.g.
  "Жим гантелей на наклонной скамье". Then add the seeder pass.
- [ ] **Step 4: Run all the backend tests.** Expected: PASS.
- [ ] **Step 5: Commit.** `feat(catalog): Russian exercise names, backfilled on startup`

### Task 4: The i18n core

**Files:**
- Create in `clients/mini-app/src/i18n/`:
  - `languages.ts`
  - `en.ts`, `uz.ts`, `ru.ts`
  - `plural.ts`
  - `languageStore.ts`
  - `I18nProvider.tsx`
  - `i18n.test.ts`

**Interfaces:**
- Produces:
  - `type Locale = "uz" | "ru" | "en"`; `DEFAULT_LOCALE: Locale = "uz"`.
  - `toLocale(language: AppLanguage): Locale` and `toAppLanguage(locale: Locale): AppLanguage`,
    using the generated `AppLanguage` type.
  - `LANGUAGE_NAMES: Record<Locale, string>`: `{ uz: "O'zbekcha", ru: "Русский", en: "English" }`.
  - `en.ts` exports `const en = {...} satisfies Catalogue` and `type Messages = typeof en`.
    `uz` and `ru` are typed `Messages`. Values are `string` or `(…args) => string`.
  - `plural(locale: Locale, count: number, forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }): string`
    uses `new Intl.PluralRules(locale)`.
  - `languageStore`:
    - `readStoredLocale(): Locale | null`
    - `storeLocale(locale: Locale, opts: { unsynced: boolean }): void`
    - `isUnsynced(): boolean`
    - `markSynced(): void`
    - All four tolerate `localStorage` throwing.
  - `I18nProvider({ children })`, plus
    `useT(): { t: Messages; locale: Locale; setLocale(locale: Locale, opts: { unsynced: boolean }): void }`.
    The initial locale is `readStoredLocale() ?? DEFAULT_LOCALE`.

- [ ] **Step 1: Write the failing tests** in `i18n.test.ts`.
  - `every catalogue has exactly the English keys, none empty`. Walk the keys recursively; strings
    must be non-empty. Call each function with sample numbers and check the result is non-empty.
  - `Russian plurals: 1 → one, 2 → few, 5 → many, 21 → one`. Use `plural("ru", n, {...})`.
  - `the provider starts in Uzbek with nothing stored, and in the stored language otherwise`.
  - `a storage that throws falls back to Uzbek without crashing`.
- [ ] **Step 2: Run them.** Run: `npx vitest run src/i18n`. Expected: FAIL (the modules don't
  exist).
- [ ] **Step 3: Implement.**
  - Start the catalogues with the keys the later tasks need. Task 6 adds the rest; the parity test
    keeps the three catalogues in step.
- [ ] **Step 4: Run them again.** Expected: PASS.
- [ ] **Step 5: Commit.** `feat(mini-app): i18n core — catalogues, plurals, stored language`

### Task 5: Wire the language to the app and the server

**Files:**
- Modify:
  - `src/App.tsx`: `I18nProvider` goes inside `TelegramProvider`, outside `QueryClientProvider` and
    `AuthProvider`.
  - `src/main.tsx`: the launch message comes from the catalogue of the stored locale, else `uz`.
  - `src/auth/AuthProvider.tsx`, `src/ErrorBoundary.tsx`: use `useT()`.
  - `src/api/mutations.ts`: `useSetAppLanguage`.
  - `src/api/queries.ts`: `useExerciseNames` uses `locale`.
- Create: `src/i18n/useLanguageSync.ts`, mounted once inside the auth boundary, e.g. in `Shell`.
- Modify: `test/msw/handlers.ts`: a `PUT /api/me/app-language` handler that updates the fixture
  profile.
- Test: `src/i18n/languageSync.test.tsx`

**Interfaces:**
- Consumes: Task 4's `useT`, `languageStore` and `toLocale`; Task 2's endpoint and types.
- Produces:
  - `useSetAppLanguage(): UseMutationResult<ProfileResponse, ApiError, AppLanguage>`. On success it
    sets the `qk.me` (profile) cache.
  - `useChooseLanguage(): (locale: Locale) => void`, the one thing the Language page calls:
    - `setLocale(locale, { unsynced: true })`;
    - the mutation;
    - on success, `markSynced()`;
    - on error, it leaves the choice unsynced and exposes the error for the banner.
  - `useLanguageSync()` runs when the profile loads:
    - if `isUnsynced()`, it re-sends the stored locale;
    - otherwise it adopts `toLocale(profile.appLanguage)` and stores it as synced.

- [ ] **Step 1: Write the failing tests.**
  - `the server's language replaces the stored one once the profile loads`: stored `en`, synced;
    server `Russian` → the UI is in Russian and storage is `ru`.
  - `an unsynced choice beats the server and is sent again` (Review Focus 2): stored `en` and
    unsynced; server `Russian` → the UI stays English, the PUT is called with `English`, and
    afterwards the choice is synced.
  - `a failed save keeps the language and stays unsynced`: the PUT returns 500 → the UI is in the new
    language, and `isUnsynced()` is true.
  - `exercise names are requested in the chosen language and refetched on a switch`. Assert the
    `lang` query parameter goes `uz`, then `ru`.
  - `the sign-in failure screen is in the stored language`.
- [ ] **Step 2: Run them.** Run: `npx vitest run src/i18n`. Expected: FAIL.
- [ ] **Step 3: Implement** per the Interfaces.
- [ ] **Step 4: Run the whole suite.** Run: `npm run verify`. Expected: PASS. Existing tests that
  asserted English copy now render Uzbek by default.
  - Make the shared test render helper start those tests in `en` (seed `localStorage` with
    `mygym.appLanguage = "en"` in `test/setup.ts`'s `beforeEach`), rather than rewriting their
    copy.
  - A test about the default language clears it.
- [ ] **Step 5: Commit.** `feat(mini-app): the chosen language drives the app and is saved on the server`

### Task 6: Every screen in three languages

**Files:**
- Modify every component with user-facing text:
  - `src/routes.tsx` (tab labels)
  - `src/today/*`, `src/history/*`, `src/preview/*`, `src/session/*`, `src/profile/*`, `src/ui/*`
    (aria labels, `EmptyState` callers)
  - `src/errors/codes.ts` (messages become catalogue keys)
  - Main Button labels wherever they are set
- Modify the date formatting:
  - `src/history/historyFormat.ts` takes a `locale` parameter;
  - `TodayScreen`'s date line uses `locale`;
  - `WeekGroup.tsx` replaces `day.dayOfWeek.slice(0, 3)` with a short weekday from `Intl` in
    `locale`;
  - also `restLabel`, and any other number or date text.
- Test: `src/i18n/screens.i18n.test.tsx`

**Interfaces:**
- Consumes: `useT()`.
- Produces:
  - `shortWeekday(dayOfWeek: DayOfWeek, locale: Locale): string`, in `src/i18n/dates.ts`.
  - `errors/codes.ts`:
    - `messageFor(code, t)` replaces the stored English `message`;
    - `CODES` keeps its codes and recovery actions, and gains a `messageKey`.

- [ ] **Step 1: Write the failing tests.**
  - `no screen shows a raw key or an English word in Uzbek`. Render Today, History, Profile, the day
    preview and a session in `uz` through the existing MSW fixtures.
    - Assert that none of a list of English UI words appears ("Today", "History", "Profile",
      "Start", "Finish", "workouts", "Save").
    - Assert that no text matches `/^[a-z]+(\.[a-zA-Z]+)+$/`.
  - `Today in Russian`: the tab label "Сегодня", the week line with a Russian plural for 1 and for 3,
    and Russian weekday abbreviations.
  - `the week list's weekday follows the language`: Monday shows as "Du" in `uz`, "Пн" in `ru`, and
    "Mon" in `en`.
    - Use whatever `Intl` returns for `{ weekday: "short" }`. Compute the expected value with the
      same `Intl` call, as the History month test does, because CI locale data varies.
  - `error messages are translated`: `session.already_in_progress` in `ru` is not the English text.
- [ ] **Step 2: Run them.** Run: `npx vitest run src/i18n`. Expected: FAIL.
- [ ] **Step 3: Implement.** Do it screen by screen, moving each string into all three catalogues.
  - English copy stays exactly as today, so the existing tests, which run in `en` after Task 5,
    stay green.
  - This also fixes "1 workouts" through `plural`.
- [ ] **Step 4: Run the whole suite.** Run: `npm run verify`. Expected: PASS.
- [ ] **Step 5: Commit.** One commit per area is fine, e.g.
  `feat(mini-app): Today and History in Uzbek, Russian, English`.

### Task 7: The Profile draft provider and the Language page

**Files:**
- Create:
  - `src/profile/ProfileDraftProvider.tsx` (mounted above the router in `App.tsx`)
  - `src/profile/LanguageScreen.tsx`
- Modify:
  - `src/profile/ProfileScreen.tsx`: the draft comes from the provider; a **Settings** group at the
    top with the Language and Timezone rows.
  - `src/routes.tsx`: `/profile/language`, plus `/profile/timezone` for Task 8. They are not tab
    roots.
- Test: `src/profile/profile.test.tsx`

**Interfaces:**
- Consumes: `useChooseLanguage` (Task 5).
- Produces:
  - `useProfileDraft(): { draft: Draft | null; setDraft(update: (d: Draft) => Draft): void; reset(): void }`.
  - It seeds from the profile exactly as `ProfileScreen` does today (first load only), and is reset
    after a successful save.

- [ ] **Step 1: Write the failing tests.**
  - `choosing Русский switches the app, saves it, and goes back`:
    - the PUT is called with `"Russian"`;
    - the path returns to `/profile`;
    - the Profile title is in Russian.
  - `the current language is checked`.
  - `an unsaved Profile edit survives a visit to the Language page`: type a bodyweight, open
    Language, go back → the value is still there and Save is shown.
  - `switching language in the middle of a workout keeps the session` (Review Focus 1):
    - open a session with a pending rest timer and switch language through the provider;
    - the Main Button label changes language;
    - the rest pill is still counting;
    - the logged sets are unchanged.
- [ ] **Step 2: Run them.** Run: `npx vitest run src/profile`. Expected: FAIL.
- [ ] **Step 3: Implement.** The Language page is a `ListGroup` of three `ListRow`s with a check
  icon on the current row. Telegram Back goes to `/profile`, through the existing `useBackButton`
  mapping.
- [ ] **Step 4: Run the whole suite.** Run: `npm run verify`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(mini-app): language setting in Profile; the profile draft survives sub-pages`

### Task 8: The timezone picker

**Files:**
- Create:
  - `src/profile/timezones.ts`: the bundled IANA list as a generated constant, with a header comment
    giving the one-line command that produced it (e.g. `node -e` over
    `Intl.supportedValuesOf("timeZone")` on Node 24).
  - `src/profile/timeZoneOptions.ts`
  - `src/profile/TimezoneScreen.tsx`
- Modify: `src/profile/ProfileScreen.tsx` (the Timezone row opens the page; the old free-text
  field is removed).
- Test: `src/profile/timezone.test.tsx`

**Interfaces:**
- Produces:
  - `listTimeZones(current: string): string[]`:
    - the source is `Intl.supportedValuesOf("timeZone")` when it exists, else the bundled list;
    - `current` is always included;
    - the result is sorted and has no duplicates.
  - `formatOffset(zone: string, at: Date): string`, giving `"UTC+05:00"`, `"UTC−03:30"` or
    `"UTC+00:00"`.
    - It uses `timeZoneName: "longOffset"` when the WebView supports it.
    - Otherwise it computes the offset from `formatToParts` of the same instant in `zone` and in UTC.
  - `matchesZone(zone: string, offsetLabel: string, query: string): boolean`. It is
    case-insensitive, treats `/` and `_` as spaces, and also matches against the offset label.
  - `suggestedZone(saved: string): string | null`. It returns the phone's zone when that differs
    from `saved`, or when `saved` is `"UTC"`; otherwise `null`.

- [ ] **Step 1: Write the failing tests.**
  - `"tashkent" and "asia tash" find Asia/Tashkent; "+05" finds it too`.
  - `a saved zone missing from the list is still listed and selected` (Review Focus 3): saved
    `"Asia/Calcutta"` with a stubbed list that lacks it.
  - `without Intl.supportedValuesOf the bundled list is used` (Review Focus 4): delete it on a stub.
  - `formatOffset gives UTC+05:00 for Tashkent and UTC+00:00 for UTC, with or without longOffset`.
  - `picking a zone puts it in the draft, goes back, and Save sends it`:
    - the `PATCH /api/me` body has `timeZoneId: "Asia/Tashkent"`;
    - nothing is saved before Save.
  - `the phone's zone is suggested when the saved one is UTC`.
- [ ] **Step 2: Run them.** Run: `npx vitest run src/profile`. Expected: FAIL.
- [ ] **Step 3: Implement.** The page has a search field at the top, then a "Suggested" group, then
  "All timezones". The list is rendered plainly: about 420 rows is fine without virtualisation.
- [ ] **Step 4: Run the whole suite.** Run: `npm run verify`, then `npm run build`. Expected: PASS
  and a clean build.
- [ ] **Step 5: Commit.** `feat(mini-app): pick the timezone from every standard zone`

### Task 9: Mocks, program labels, docs

**Files:**
- Modify:
  - `test/msw/browser.ts` and `src/telegram/fake-runtime.ts`: `?lang=uz|ru|en` seeds the stored
    locale before the app mounts, in dev mock mode only.
  - `clients/mini-app/README.md`: the `&lang=` parameter.
  - `scripts/programs/akmal-3day.json`: the labels become `Yuqori tana`, `Oyoq + qorin` and
    `Butun tana`, for Monday, Wednesday and Friday.
- Test: `tests/MyGym.Modules.Training.Domain.Tests/SeedProgramFileTests.cs` (existing, must stay
  green).

- [ ] **Step 1: Make the changes.** Run `dotnet test --filter SeedProgramFileTests` and
  `npm run verify`. Expected: PASS.
- [ ] **Step 2: Check the production bundle.** Confirm it still holds no mock code: `npm run build`,
  then grep `dist/` for `scenarioHandlers`. Expected: no match.
- [ ] **Step 3: Commit.** `chore: language in the mock scenarios; Uzbek labels for the author's program`

---

## After the last task (the phase's release steps, from the roadmap)

1. **Final review.** One fresh whole-branch reviewer on the most capable model (executing-plans).
   Then the read-only `architect` review, because this phase has a migration and an API change. Then
   the automatic `api-conventions-advisor`.
2. **Screenshots for the owner.** Every changed screen in `uz`, `ru` and `en`, light and dark, using
   `?scenario=…&lang=…`. Include the Language and Timezone pages.
3. **Deploy, after asking.** Both images change: the API has a migration and the catalog backfill.
   - Build both on the PC and load them on the server.
   - Then, after the owner's yes, re-run `scripts/seed_program.py` on the server for the new
     labels.
4. **Wrap up.** Update HANDOFF and the roadmap's status column, commit and push. Give the owner the
   Phase 2 (avatar) prompt.
