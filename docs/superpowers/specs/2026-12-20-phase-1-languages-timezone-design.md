# Phase 1: languages and timezone — design

Status: agreed with the owner 2026-12-20 (the decisions in [the roadmap](2026-12-20-roadmap.md#phase-1-languages-and-timezone)).
Calls marked *(builder's call)* were made while writing this up; the owner can overturn them.

## Why

The owner trains in Uzbekistan and wants the app in Uzbek first, with Russian and English for other
people. Today the app's text is English, while dates follow the phone's locale. On the owner's phone
that gives English buttons next to Uzbek weekday names ("0 of 3 workouts · Dushanba, Chorshanba,
Juma"). The Profile timezone is a free-text field the athlete can get wrong, and the server rejects
anything that isn't a valid timezone id.

Success: someone who opens the app sees it entirely in Uzbek, can switch to Russian or English in
Profile, sees the change on every screen at once, and gets the same language on another phone. The
timezone is picked from a list, never typed.

## Goals

1. Every string the Mini App shows exists in Uzbek, Russian and English. That covers screens, buttons,
   empty states, error messages, Telegram's Main Button text, the launch, sign-in and error
   screens, and accessibility labels.
2. Dates, weekday and month names, plurals ("1 workout", "3 workouts") and numbers follow the
   chosen language, not the phone's.
3. Exercise names follow the chosen language. Russian names are added for every catalog exercise.
4. The language is chosen in Profile, applies instantly, and is saved on the server.
5. The timezone is chosen from a searchable list of every standard (IANA) timezone, each with its
   current UTC offset.

## Non-goals

- Translating names the user typed or that came from the user's own program (program and day
  names). Phase 3's ready-made programs bring their own per-language names.
- The bot's chat replies. They are already Uzbek.
- Right-to-left languages, or any language beyond these three.
- Inferring the language from Telegram's `language_code`. The owner chose Uzbek as the default for
  everyone.

## Anti-goals

- A screen that mixes languages: an English button on an Uzbek screen, or a raw message key such as
  `today.hero.start` shown to the user.
- A language switch that loses unsaved Profile edits, or that needs the Save button.
- A new npm dependency for translation. The app is small (about 2,400 lines of TSX), and the
  platform's `Intl` covers dates, plurals and numbers.

## The design

### Language: what the user sees

Profile gains a **Settings** group at the top of the existing settings, with one row:

```
SETTINGS
Language                       O'zbekcha  ›
Timezone                  Asia/Tashkent  ›
```

Tapping **Language** opens a short page with three rows, each in its own language, with a check on
the current one:

```
‹ Profile          Language
  O'zbekcha                    ✓
  Русский
  English
```

Tapping a row:

- switches the whole app at once;
- saves the choice on the server;
- goes back.

If the save fails, the app keeps the new language on this device, marks it **unsynced** in
`localStorage`, and shows an error banner. While it is marked unsynced, the device's choice beats
the server's value, and the app sends it again at the next launch, after sign-in, until a save
succeeds. Being in the language they picked matters more than the server copy. *(builder's call)*

The language page and the timezone page are separate routes under Profile (`/profile/language`,
`/profile/timezone`), with Telegram's Back button.
- Today the Profile draft is local state in `ProfileScreen`, and leaving the route throws it away.
  The draft moves into a provider above the routes, so unsaved edits survive a visit to either page.
  *(builder's call)*
- That provider also keeps the draft across tab switches, which fixes one of the redesign's known
  behaviour changes.

**Uzbek spelling.** Uzbek text uses the plain ASCII apostrophe (`O'zbekcha`, `Ko'krak`), not
`ʻ`/`ʼ`. The stored exercise names already do, phones type it, and exercise search matches only
what the user can type. *(builder's call)*

**The week list's weekday column.** In `WeekGroup.tsx`, `day.dayOfWeek.slice(0, 3)` hard-codes an
English abbreviation ("Mon"). It becomes the short weekday name in the chosen language, from `Intl`.
The same applies to every other place that shows a weekday or a month.

**Before the profile has loaded** (the launch, sign-in and sign-in error screens), the app uses the
language last saved on this device (`localStorage`). On a first visit it uses Uzbek. After the
profile loads, the server's value wins and is written to `localStorage`.

### Language: how it is built (client)

- `src/i18n/` holds one message catalogue per language: `uz.ts`, `ru.ts`, `en.ts`.
  - The English catalogue defines the key set. The other two are typed `Record<MessageKey, …>`, so a
    missing or extra key fails `tsc`.
  - Messages that take values are functions, e.g. `(count: number) => string`. That way each
    language owns its own plural rules and word order. Plural forms come from `Intl.PluralRules`:
    Russian needs one/few/many; Uzbek and English need one/other.
- An `I18nProvider` plus a `useT()` hook. The provider holds the current language and exposes
  `t` (the catalogue), `locale` (`uz`, `ru`, `en`) and `setLanguage`.
  - Every `toLocaleDateString(undefined, …)` and every other `Intl` call takes `locale` instead of
    the phone's locale.
- `errors/codes.ts` keeps its codes and recovery actions, but its messages become catalogue keys.
- Telegram's Main Button and the Back button labels come from the catalogue too.
- The `lang` sent to `GET /api/exercises` is the chosen language. Today it is Telegram's
  `language_code`. The exercise query is keyed by language, so a switch refetches the names.
- The fake Telegram runtime and the `?scenario=` mocks accept `&lang=uz|ru|en`, so screenshots can be
  taken in each language. *(builder's call)*

### Language: how it is built (server)

- **Domain.** `AppUser` gains `AppLanguage AppLanguage` and `ChangeAppLanguage(AppLanguage)`.
  - The enum is `Uzbek = 1`, `Russian = 2`, `English = 3`, numbered from 1 like the module's
    other enums.
  - It lives on the user, not on `AthleteProfile`, so the existing `PATCH /api/me`, which replaces
    the whole athlete profile, cannot reset it. *(builder's call)*
- **Persistence.** New column `users.app_language`, `int`, not null, default `1` (Uzbek).
  - It is one additive EF Core migration in the Identity module. Existing rows get Uzbek, as agreed.
  - Migrations already run at API start.
- **Wire** (designed to the API conventions):
  - `ProfileResponse` gains a required `appLanguage` (`AppLanguage`, serialized as a string like
    the other enums: `"Uzbek"`, `"Russian"`, `"English"`). This is an additive response field (`VER-03`).
  - New `PUT /api/me/app-language` with body `{ "appLanguage": "Russian" }` returns `200` with the
    full `ProfileResponse`.
    - It is a `PUT` because it replaces the one value (`HTTP-03`), which also makes it idempotent.
    - An out-of-range number gets the host's `[EnumDataType]` validation response (`400`), and an
      unknown name such as `"French"` fails JSON binding (`400`). Both match an invalid
      `preferredUnit` today. The domain's `profile.app_language_invalid` stays as the defence behind
      them, for any caller that skips the host.
    - It requires sign-in like the rest of `/api/me` (none of which declares `401` in the OpenAPI
      document yet, a gap that predates this phase), and has a small request size limit, like
      `PATCH /api/me`.
  - The existing `languageCode` (Telegram's) is unchanged. It is a different concept: what Telegram
    reports, not what the user chose.
- **Exercise names.**
  - `CatalogSeed` gains a Russian name for every exercise.
  - `CatalogSeeder` today inserts only missing exercises. It also adds any seed name an existing
    exercise lacks. That pass is additive and idempotent, and never overwrites a name already
    stored. It is the data backfill for the live database.
  - `NameFor` keeps its fallback to English for a language with no name.
- After the change, run `bash scripts/dump-openapi.sh`, then `npm run api:types`.

### Timezone

The Profile **Timezone** row opens a picker page:

```
‹ Profile          Timezone
  [ Search                     ]
  SUGGESTED
  Asia/Tashkent       UTC+05:00  ✓
  ALL TIMEZONES
  Africa/Abidjan      UTC+00:00
  …
```

- **The list** is every IANA zone the server also accepts.
  - The source is `Intl.supportedValuesOf("timeZone")` where the WebView has it, with a bundled list
    as the fallback for older WebViews (it needs Chrome 99 or Safari 15.4).
  - The bundled list is a generated constant in the repository, not a dependency. *(builder's call)*
  - The current saved value is always shown, even if a list lacks it.
- **Suggested** is the phone's own zone (`Intl.DateTimeFormat().resolvedOptions().timeZone`), when
  it differs from the saved one or the saved one is `UTC`.
- **Display:** the IANA id with `_` shown as a space, plus the current offset, e.g. `UTC+05:00`. The
  offset is worked out on the phone with `Intl`. Region and city names stay as the IANA ids in every
  language: the localised names in `Intl` are uneven across WebViews. *(builder's call)*
- **Search** matches the id with `/` and `_` ignored, and is case-insensitive. Typing `tashkent`,
  `asia tash` or `+5` finds Tashkent; the offset text is searchable too.
- **Choosing a zone** sets it in the Profile draft and goes back. The Profile Save button then appears
  as for any other edit. That keeps one way of saving the profile. *(builder's call)*

No server change: `PATCH /api/me` already validates `timeZoneId` against the system timezone list.

### The owner's day labels (agreed 2026-12-20)

The owner's program labels its days "Dushanba — Upper Body", "Chorshanba — Legs + Core" and
"Juma — Full Body". Once the weekday shows by itself in the chosen language, these labels repeat it
and stay half English. The owner chose to rename them in Uzbek:

| Weekday | New label |
| --- | --- |
| Monday | Yuqori tana |
| Wednesday | Oyoq + qorin |
| Friday | Butun tana |

- `scripts/programs/akmal-3day.json` gets the new labels.
- The live program gets the same rename at deploy time, through HANDOFF's documented edit loop:
  re-run `scripts/seed_program.py` on the server. It updates the program in place through the public
  API. The command is shown to the owner and run only after a yes.
- These labels are the owner's own text, so they stay Uzbek in every language.

## Constraints

- No new npm or NuGet package. Ask first if one turns out to be needed.
- Strict TypeScript with `exactOptionalPropertyTypes`, as today.
- The architecture tests stay green. Never the EF Core InMemory provider.
- The migration is additive only (`BC-02`). Old clients keep working: `appLanguage` is a new
  response field they ignore, and nothing they send changes meaning.
- The visual design is the redesign's. The new pages are grouped lists like Profile.

## Tests that prove it

- Each catalogue has exactly the English key set. Enforced by `tsc`; a test also checks that no
  message is an empty string.
- Rendering each screen in each language shows no raw key, and a sample screen shows the expected
  Uzbek, Russian and English text.
- Plurals: 1, 2, 5 and 21 workouts in Russian give the one/few/many/one forms.
- Choosing a language re-renders the screens in it, calls `PUT /api/me/app-language`, and survives a
  reload (`localStorage`). A failed save shows the banner and keeps the language.
- Before the profile loads, the launch screen is in the stored language, else Uzbek.
- The exercise query uses the chosen language and refetches on a switch.
- Timezone picker:
  - search finds `Asia/Tashkent` by `tashkent`;
  - picking it puts it in the draft, and Save sends it;
  - the saved value is listed even when it is missing from the list;
  - the bundled fallback is used when `Intl.supportedValuesOf` is missing.
- Server:
  - the endpoint stores the language and returns it in `GET /api/me`;
  - an invalid value is rejected with 400 at the endpoint (the domain's `profile.app_language_invalid`
    stays as the defence behind it);
  - `PATCH /api/me` does not change the language;
  - an existing user without a stored language reads as Uzbek after the migration;
  - the seeder adds Russian names to existing exercises without touching existing ones, and is
    idempotent.

## Left to the builder

- The key names and the catalogue layout.
- Whether `I18nProvider` sits inside or beside `AuthProvider`. It must render the sign-in
  screens in the stored language.
- The exact Russian and Uzbek wording, for the owner to review from the screenshots.
- How the bundled timezone list is generated. It is a one-off script, kept or noted in the README.
