# MyGym Mini App — visual redesign

Date: 2026-12-17. Status: draft for the owner's approval.

This is the first of two projects the owner asked for on 2026-12-16. The second, letting each user
pick a ready-made program or build their own and schedule it (choice "C": both, ready-made first),
gets its own design after this one. It will add a **Programs** tab to the navigation defined here.

## 1. Intent

The owner opened the Mini App in Telegram and called its design the worst they had seen. They want a
modern design in the spirit of Apple's own apps. Until now the app has had one user, the owner. The
second project opens it to other people, who will judge it in the first few seconds.

The app's job does not change. It shows today's workout, logs sets one tap at a time during
training, runs the rest timer, and keeps the history. The redesign changes how all of that looks and
feels, not what it does.

## 2. Goals, non-goals, anti-goals

**Goals**

- A polished, consistent look across every screen, modelled on Apple Fitness and Health: large bold
  titles, rounded cards on a grouped background, generous spacing, large numbers.
- Bottom tab navigation for the top-level screens.
- Light and dark mode that follow the user's Telegram setting.
- Small touches that make it feel native: haptic taps, smooth transitions, Telegram's own header and
  background tinted to the app's colours.

**Non-goals**

- No backend or API change. Everything here uses responses the API already returns.
- No new features beyond what the new layout needs (the weekly progress ring in §6.1 is derived
  from existing data). Program choosing and building are the next project.
- No change to language or translations.
- No per-day "done" ticks on the week list. `SessionSummaryResponse` carries no program-day id, so
  matching a finished session to a day needs an API change. It can join the next project.

**Anti-goals: the redesign fails if any of these happen, even if it looks good**

- Logging a prescribed set takes more than one tap.
- Optimistic logging, idempotent retries, the row derivation (spec 2026-11-23 §6–§7) or the rest
  timer's correctness after the phone sleeps behave differently.
- Numbers become harder to read at arm's length mid-set, or a tap target falls under 44 px.
- The download grows noticeably. The app opens inside Telegram, often on mobile data.

## 3. Constraints

- It runs in Telegram's in-app browser on iOS (WebKit), Android (Chrome WebView) and Desktop.
- Telegram's **Back** and **Main** buttons are native and sit outside the page. The Main button is a
  full-width bar at the bottom of the screen, below the page.
- System fonts only: SF on Apple devices, Roboto on Android. SF Pro may not be shipped to other
  platforms, and a web font costs a download.
- No new runtime dependencies. Icons are inline SVG.
- Text contrast at least 4.5:1 (3:1 for large text). Tap targets at least 44 px. Animations respect
  `prefers-reduced-motion`.
- The project rules apply: tests are never weakened (§9), and the OpenAPI files do not change
  because the API does not.

## 4. Approaches

| | Approach | Trade-off | Outcome |
|---|---|---|---|
| A | Replace the stylesheet with our own small design system (tokens + components), plain CSS as today | Full control, no dependency, smallest download, tests keep finding controls by role and text. More styling to write by hand. | **Chosen** (owner, 2026-12-17) |
| B | An iOS component kit such as Konsta UI | iOS look out of the box. Adds Tailwind as a second styling system, a heavier bundle, every screen's markup rewritten, a "kit" look. | Rejected |
| C | Telegram's UI kit (`@telegram-apps/telegram-ui`) | Looks like Telegram, not Apple. Works against the request. | Dropped |

Colour approach: the app's **own palette**, not the user's Telegram colours (the owner left the
pick to us). Telegram themes differ per user and made the app look like a plain form, which is a
likely part of the complaint. This replaces the "follow the user's Telegram theme" decision in spec
2026-11-23 §5. Amend that spec when this ships.

## 5. The design system

### Colour

Two palettes, switched by a `data-scheme="light|dark"` attribute on `<html>`.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F2F2F7` | `#000000` | grouped page background |
| `--surface` | `#FFFFFF` | `#1C1C1E` | cards, list groups |
| `--surface-2` | `#E5E5EA` | `#2C2C2E` | steppers, pressed states, tracks |
| `--text` | `#000000` | `#FFFFFF` | |
| `--text-2` | `#6C6C70` | `#8E8E93` | secondary text (≥ 4.5:1 on `--surface`) |
| `--separator` | `#C6C6C8` | `#38383A` | hairlines inside groups |
| `--accent` | `#19803A` | `#30D158` | buttons, checks, progress, active tab |
| `--on-accent` | `#FFFFFF` | `#000000` | text on accent fills |
| `--danger` | `#D70015` | `#FF453A` | not-saved, destructive |

The light accent is a deep green chosen so white button text passes 4.5:1 (about 5:1). The dark
accent is Apple's bright system green, with black text on top. The builder may tune exact values,
provided the contrast rules hold. Check every text/background pair.

**Which scheme:** Telegram's `colorScheme`, updated on its `themeChanged` event. Outside Telegram
(the dev fake), use `prefers-color-scheme`. On every change, call `setHeaderColor`,
`setBackgroundColor` and `setBottomBarColor` with the current `--bg`, so Telegram's own bar and
overscroll area match. Older clients lack some of these: feature-detect them and skip the call
quietly.

### Type

System stack: `-apple-system, BlinkMacSystemFont, "SF Pro Text", Roboto, "Segoe UI", sans-serif`.
Numbers use `font-variant-numeric: tabular-nums`, so timers and weights don't jitter.

| Style | Size / weight | Use |
|---|---|---|
| Large title | 34 / 700 | screen titles on tab roots |
| Title | 22 / 700 | hero card, pushed screen titles |
| Headline | 17 / 600 | card names, list primary |
| Body | 17 / 400 | default (Telegram's own body size, kept) |
| Subhead | 15 / 400 | secondary lines |
| Footnote / caps | 13 / 600, uppercase, letter-spaced | section headers ("THIS WEEK") |
| Big number | 28 / 600 tabular | weight × reps on the active set row, rest timer |

### Shape, spacing and depth

- Radius 14 px on cards and list groups, 10 px on buttons and steppers, full pill on the rest timer
  and badges.
- Spacing scale 4 / 8 / 12 / 16 / 20 / 24 / 32. Screen side padding 16. Gap between groups 24.
- Depth comes from the grouped background against white cards. Shadows only on floating elements
  (rest timer, tab bar blur), never on cards.
- The tab bar has a translucent background with `backdrop-filter: blur(20px)` and a solid fallback
  where it is unsupported.

### Components

Restyled or new, each a small React component over the shared CSS:

- **ListGroup / ListRow**: the inset grouped list (primary, secondary, trailing value or chevron),
  hairline separators inset from the left.
- **Card**: plain surface block. **HeroCard**: larger, with a title, a meta line and a full-width
  button.
- **Button**: filled (accent), tinted (accent at ~15% opacity, accent text), plain (text only).
- **Stepper**: a −/+ capsule around the value, 44 px targets.
- **CheckButton**: a 44 px round button, an empty ring when pending, filled accent with a white tick
  when logged, and a red ring with "Retry" when failed.
- **ProgressRing**: an SVG ring used by the weekly progress on Today and by the rest timer.
- **Badge**: a small pill ("Today", "In progress").
- **TabBar**: icon + label, accent when active.
- **EmptyState / ErrorBanner / Spinner**: restyled. Spinner becomes a small iOS-style activity
  indicator, or skeleton rows where a list is loading.

### Motion and haptics

- A pushed screen slides in from the right, 250 ms ease-out. A tab change crossfades, 150 ms.
  Expanding an exercise card animates its height. With reduced motion: no slides, instant changes.
- Haptics through Telegram: `impactOccurred("light")` when a set is logged, `selectionChanged` on a
  stepper step, `notificationOccurred("success")` when the rest timer ends (existing), and
  `notificationOccurred("error")` when a set fails to save.

## 6. Screens

Navigation: a **tab bar** with Today, History and Profile. The next project adds Programs between
Today and History. Tab roots show no Telegram Back button. Day preview and Session (live or
read-only) are pushed screens: the tab bar hides and the Back button shows. The Shell's `atRoot`
test becomes "is a tab root", not `pathname === "/"`.

### 6.1 Today

```
 Today                         ← large title
 Wednesday, 17 December        ← subhead, device date

 ┌──────────────────────────────┐
 │ RESUME · IN PROGRESS         │   only while a session is open; replaces the hero
 │ Upper body                   │
 │ 7 working sets so far        │
 │ [        Resume workout    ] │
 └──────────────────────────────┘
 ┌──────────────────────────────┐
 │ TODAY                        │   hero: the day scheduled for today
 │ Upper body                   │
 │ 6 exercises · 18 sets        │
 │ [        View workout      ] │   opens the day preview
 └──────────────────────────────┘

 THIS WEEK
 ┌──────────────────────────────┐
 │  ◔  2 of 3 workouts          │   progress ring
 ├──────────────────────────────┤
 │ Mon  Lower body           ›  │
 │ Wed  Upper body   Today   ›  │
 │ Fri  Full body            ›  │
 │ —    Mobility             ›  │   unscheduled days last
 └──────────────────────────────┘
       ◉ Today   ◷ History   ◯ Profile
```

- **Hero states, checked in this order:**
  - **(a) A session is in progress.** The Resume card replaces the hero.
  - **(b) A session was completed today** (device date, from the same week's sessions the ring uses).
    A "Done for today" hero with a check, the working-set count and duration, and "Next: Friday ·
    Full body" when there is a next scheduled day. It has no button. Without this state, Finish
    returns to a hero inviting the same workout again. The day stays reachable from the week list.
    *(Our call.)*
  - **(c) A day is scheduled today.** The hero as drawn.
  - **(d) The program has scheduled days, but none today.** A "Rest day" hero naming the next
    scheduled day, with no button.
  - **(e) No day in the program has a weekday.** No hero. The week group is titled "YOUR WORKOUTS"
    and lists every day in program order, which is today's behaviour for people who train whenever
    they can. Guessing the "next" day would need data the summaries don't carry. *(Our call.)*
  - **(f) No active program.** An empty state. The next project gives it a "Choose a program"
    action; for now it keeps today's text.
- **Hero button is "View workout", not "Start".** It opens the day preview, whose Main button
  starts the session, as today. Starting straight from Today would skip the warm-up overview and
  make an accidental tap start a session. *(Our call.)*
- **Weekly ring:** completed sessions whose `startedAt` falls in the current Monday-to-Sunday week
  (device time), out of the number of program days that have a weekday. If no day has a weekday,
  show "N workouts this week" with no ring. This is a pure function with its own unit tests. Data:
  `GET /api/sessions` for the current week. The builder checks whether the endpoint's `from`/`to`
  filters exist as specified (backend spec §7) and falls back to the first page if not.
- Week rows are sorted Monday→Sunday from `dayOfWeek`, then unscheduled days in program order.
  Today's row carries the "Today" badge.

### 6.2 Day preview (pushed)

A title with the day label, then a meta line (exercise count, working sets). Then one card per
exercise: the name as headline; "3 × 8–10 · rest 2–3 min" as subhead; warm-up steps and the
suggested working weight as small rows with big numbers. The Main button stays "Start workout".

### 6.3 Session (pushed; live or read-only)

```
 Upper body                         ← title
 0:12:41 · 7 of 21 working sets     ← subhead, tabular
 ▓▓▓▓▓▓░░░░░░░░░░░░░░░░             ← thin accent progress bar

 ┌──────────────────────────────┐
 │ Bench press             ✓    │   collapsed, done: name + logged summary
 │ 80×8  80×8  80×7             │
 └──────────────────────────────┘
 ┌──────────────────────────────┐
 │ Incline DB press             │   expanded: the current exercise
 │ 3 × 8–10 · rest 2–3 min      │
 │ WARM-UP                      │
 │  12.5 kg  × 10          (✓)  │   logged: filled check
 │  17.5 kg  ×  5          ( )  │   pending: tap numbers to adjust, tap ring to log
 │ WORKING                      │
 │  27.5 kg  ×  8   RIR    ( )  │
 │  27.5 kg  ×  8          ( )  │
 │  + Add set                   │
 └──────────────────────────────┘

              ╭──────────────╮
              │ ◔ 1:47   ✕   │     floating rest pill, above the Main button
              ╰──────────────╯
 [            Finish workout            ]   ← Telegram Main button (native)
```

- The title is the program day's label, looked up from the program through the session's
  `programId`/`programDayId`, with "Workout" as the fallback (ad-hoc sessions, deleted days). The
  Resume card on Today uses the same lookup.
- The behaviour is unchanged: one expanded card, its choice, the row derivation, optimistic
  logging, "+ Add set", RIR collapsed until tapped, and read-only mode for finished sessions.
- **The "Log" button becomes the CheckButton.** It is still one tap, and its accessible name says
  what it does ("Log working set 2"). Tapping a number still swaps it for a Stepper in place.
- The rest timer becomes a floating pill with a ProgressRing and the remaining time. It turns accent
  with "Rest done" at zero. ✕ dismisses it. It never covers the active row's CheckButton: the page
  keeps bottom padding equal to the pill's height.
- "Saving" becomes a subtle state of the CheckButton (a spinner arc) rather than a text label.
  "Not saved" stays as text next to the red ring, because it must be noticed.

### 6.4 History (tab root)

A large title, then sessions grouped by month under footnote headers ("DECEMBER 2026"). Each row
shows the date ("Tue 16 Dec") as primary, then duration and working sets ("54 min · 18 sets") as
secondary, with an "In progress" or "Abandoned" badge where relevant and a chevron. Paging stays as
today, with a "Load more" row at the end.

### 6.5 Profile (tab root)

An iOS-settings-style form: grouped rows with the label on the left and the value or control on the
right. Every field the form has today stays, with the same meaning: unit as a two-segment control;
birth year (not age), bodyweight, increment, experience, training days, minutes per session and
time zone as steppers, pickers or number inputs.
The Main button shows **"Save" only while there are unsaved changes**. After a save it hides, a
short "Saved" confirmation appears, and the user stays on the tab. Today, saving navigates to Today,
which no longer fits a tab.

### 6.6 Shared states

- The full-screen message when the app is opened outside Telegram is restyled as a centred card with
  the app's icon/name, keeping its text.
- Loading uses skeleton rows on lists and a centred activity indicator elsewhere. Error banners
  become an inline card with a "Try again" tinted button.

## 7. Telegram runtime changes

`TelegramRuntime` (`src/telegram/runtime.ts`) and its fake gain, declared like the existing members:

- `colorScheme: "light" | "dark"` and `onThemeChanged(callback): unsubscribe`.
- `setChromeColors(bg: string)`, which calls `setHeaderColor`, `setBackgroundColor` and
  `setBottomBarColor` when the client has them.
- `impact(style)`, `selectionChanged()` and `notifyError()` beside the existing `notifySuccess()`.
- The Main button takes the accent colour: `--accent` for the button and `--on-accent` for its text,
  through the SDK's button parameters, re-applied on every theme change. Otherwise it would stay
  the user's Telegram blue under a green design, the very look §4 moves away from. *(Our call.)*

`useThemeParams` is replaced by a `useColorScheme` hook that sets `data-scheme` and the chrome
colours. The `--tg-*` variables are no longer read. Safe areas: the tab bar and floating pill pad
by `max(env(safe-area-inset-bottom), var(--tg-safe-area-inset-bottom, 0px))`. The builder confirms
which variables `telegram-web-app.js` sets in the current SDK.

## 8. Rollout

Web image only; the API image is untouched (see HANDOFF "Rebuild only what changed"). Rollback is the
previous `IMAGE_TAG`. The owner approves screenshots **before** the deploy, and checks it in Telegram
on their phone after.

## 9. Verification

- `npm run verify` (typecheck + all tests) passes. Tests whose queries depend on old markup (for
  example a button named "Log") are updated to find the new control by its accessible name and
  still assert the same behaviour. No assertion is dropped or loosened. Any test that has to change
  meaning is called out in the commit with the reason.
- New unit tests: the hero-state choice (all six states and their order), the weekly-progress function (week boundaries, Sunday, no weekdays, abandoned
  sessions not counted), `useColorScheme` (initial scheme, theme change, missing SDK methods),
  tab-root back-button behaviour, Profile's Save visibility and stay-on-tab.
- Screenshots: headless Edge at 390×844 against `VITE_USE_MSW=1 VITE_TELEGRAM_FAKE=1`, in light and
  dark, covering Today (all six hero states), Day preview, live Session with the rest pill, a
  read-only Session, History, Profile, an error state and the outside-Telegram message. These are
  shared with the owner for approval.
- Contrast checked for every token pair in §5.
- Bundle size reported before and after. It should not grow by more than a few kB gzipped.
- On a real device: the owner opens it from the bot on Android, logs a set, and checks the rest
  timer and dark mode.

## 10. Left to the builder

Exact spacing and shade tuning within the rules above, icon drawings, animation curves, how the CSS
is split into files, component and file names (one component per file, per the conventions), and
skeleton details.
