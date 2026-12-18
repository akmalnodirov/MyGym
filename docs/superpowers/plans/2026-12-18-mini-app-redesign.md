# Mini App redesign: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle every Mini App screen into the Apple-like design of the spec: the app's own
light/dark palette, a tab bar, a new Today screen and a one-tap CheckButton. Behaviour stays the
same.

**Architecture:**
- Plain CSS design tokens on `:root[data-scheme]`, plus small React UI components in `src/ui/`.
- `TelegramRuntime` grows a few members (colour scheme, chrome and Main-button colours, haptics)
  that a new `useColorScheme` hook drives.
- Today's decisions (which hero, the weekly progress, the order of the week) are pure functions with
  their own tests. Screens only render them.

**Tech Stack:** React 19, react-router 8, TanStack Query 5, Vite 8, vitest 5 + Testing Library +
MSW 3, TypeScript strict. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-17-mini-app-redesign-design.md` (approved 2026-12-18).
Read it first. Section numbers below (§5, §6.1 …) refer to it.

## Global Constraints

- No backend, API, `openapi.json` or `src/api/generated.ts` change.
- No new runtime or dev dependency. Icons are inline SVG components.
- Colour tokens as in spec §5. Light accent `#19803A` with `#FFFFFF` text; dark accent `#30D158`
  with `#000000` text. Every text/background pair ≥ 4.5:1 (3:1 for ≥ 24 px or ≥ 19 px bold).
- System font stack `-apple-system, BlinkMacSystemFont, "SF Pro Text", Roboto, "Segoe UI",
  sans-serif`. Body 17 px. Numbers `tabular-nums`.
- Tap targets ≥ 44 × 44 px. Motion off under `prefers-reduced-motion: reduce`.
- Logging a prescribed set stays one tap. Optimistic logging, `clientSetId` idempotency, the row
  derivation (`setRows.ts`) and the rest timer's timestamp model are not modified.
- Tests are never weakened or deleted to pass. A query may change to find a restyled control by its
  new accessible name, but it asserts the same behaviour. A test whose *meaning* changes because the
  spec changed the behaviour (the `--tg-*` theme tests, Profile navigating to Today) is replaced by a
  test of the new behaviour, and the commit body says so and why.
- Conventions: one component per file, PascalCase file = component, `const` by default, no `any`,
  no `!` without a proving comment, every promise handled.
- Commits: conventional (`feat(mini-app): …`, `test(mini-app): …`, `docs: …`), no attribution lines,
  on `main`. Before committing, `git var GIT_AUTHOR_IDENT` must be `Akmal Nodirov
  <akmal.nodirov@gmail.com>`.
- Every task ends with `npm run verify` (in `clients/mini-app`) green.

## Review Focus

1. **A session that starts late on Sunday and ends after midnight.** The week is Monday to Sunday in
   device-local time, keyed on `startedAt`, so it counts in the week it started. "Done for today"
   keys on `completedAt`'s local date. Tests: Task 5 `weekProgress` and `chooseHero` cases.
2. **An older Telegram client without `setBottomBarColor`, `setHeaderColor` or Main-button
   colours.** The app renders with no exception and skips the call. Test: Task 1
   `createRealRuntime` with a WebApp stub that lacks them.
3. **The user switches Telegram to dark mid-workout.** The scheme, the chrome colours and the Main
   button's colours all re-apply without a reload. Test: Task 2 `useColorScheme` theme-change case.
4. **Long exercise names and 4-digit weights** ("Romanian deadlift with pause", `1000 lb × 10`). They
   wrap, and the CheckButton stays visible and tappable. Check: Task 10 screenshot scenario
   `long-names`, plus a CSS rule in Task 7 (`min-width: 0` on the text column, CheckButton
   `flex: none`).
5. **Profile edited and then changed back to the original values.** Save hides again, because the
   form is not dirty. Test: Task 9.

---

### Task 1: Telegram runtime additions

**Files:**
- Modify: `clients/mini-app/src/telegram/runtime.ts`
- Modify: `clients/mini-app/src/telegram/fake-runtime.ts`
- Test: `clients/mini-app/src/telegram/runtime.test.ts`, `clients/mini-app/src/telegram/fake-runtime.test.ts`

**Interfaces:**
- Produces, on `TelegramRuntime`:
  - `readonly colorScheme: ColorScheme` where `export type ColorScheme = "light" | "dark"`, read
    live from the SDK (a getter on the real runtime).
  - `onThemeChanged(callback: () => void): () => void`, which returns the unsubscribe.
  - `setChromeColors(background: string): void`, which calls `setHeaderColor`,
    `setBackgroundColor` and `setBottomBarColor`, each only if present.
  - `setMainButtonColors(colors: { background: string; text: string }): void`, via
    `MainButton.setParams({ color, text_color })` if present.
  - `impact(style: "light" | "medium"): void`, `selectionChanged(): void`, `notifyError(): void`.
    `notifySuccess` stays.
- Produces, on `FakeTelegramRuntime`:
  - `setColorScheme(scheme: ColorScheme): void`, which fires theme-changed handlers;
  - read-only `chromeColor: string | null`, `mainButtonColors: { background: string; text: string } | null`;
  - counters `impacts: number`, `selections: number`, `errorNotifications: number`.
- The fake's initial `colorScheme` comes from `window.matchMedia("(prefers-color-scheme: dark)")`
  when `matchMedia` exists, else `"light"`.

- [ ] **Step 1: Write failing tests**, in `runtime.test.ts`, reusing its `installTelegramScript` and
  extending the stub as each case needs:
  - `"colorScheme follows the SDK and onThemeChanged forwards its event"`: the stub has
    `colorScheme: "dark"` and `onEvent`/`offEvent` keeping a handler map. The test expects
    `colorScheme` to be `"dark"`. It invokes the stored `"themeChanged"` handler, expects the
    callback called once, calls the unsubscribe, and expects `offEvent` called with the same handler.
  - `"chrome and main-button colours are applied when the client supports them"`: the stub has spies
    for `setHeaderColor`, `setBackgroundColor`, `setBottomBarColor` and `MainButton.setParams`. The
    test expects each called with `"#F2F2F7"`, and `setParams` with
    `{ color: "#19803A", text_color: "#FFFFFF" }`.
  - `"an older client without the colour methods is skipped, not crashed"`: the stub lacks all four.
    `setChromeColors` and `setMainButtonColors` must not throw.
  - `"haptics map to the SDK's HapticFeedback"`: `impact("light")` →
    `impactOccurred("light")`; `selectionChanged()` → `selectionChanged()`; `notifyError()` →
    `notificationOccurred("error")`; and none throws when `HapticFeedback` is absent.

  In `fake-runtime.test.ts`:
  - `"the fake records colours, haptics and scheme changes"`: covers `setColorScheme("dark")`
    firing a subscribed handler and changing `colorScheme`, plus the three counters and two
    recorded colour fields.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/telegram`. Expected: the new
  cases FAIL (missing members).
- [ ] **Step 3: Implement the members.**
  - Extend the declared `TelegramWebApp` interface with only the members used, all optional except
    `colorScheme`: `onEvent`, `offEvent`, `setHeaderColor`, `setBackgroundColor`,
    `setBottomBarColor`, `MainButton.setParams`, and `HapticFeedback.impactOccurred` /
    `selectionChanged`.
  - The real `colorScheme` is a getter returning `webApp.colorScheme === "dark" ? "dark" : "light"`.
  - The fake mirrors all of this with recorded state.
- [ ] **Step 4: Run `npm run verify`.** Expected: all pass.
- [ ] **Step 5: Commit**: `feat(mini-app): expose colour scheme, chrome colours and haptics in the Telegram runtime`.

### Task 2: Design tokens, base styles and `useColorScheme`

**Files:**
- Create: `clients/mini-app/src/styles/tokens.css` (spec §5 colour table, type scale, radii, spacing)
- Create: `clients/mini-app/src/styles/base.css` (reset, body, `.screen`, `.large-title`, `.subhead`,
  `.section-header`, reduced-motion rule)
- Modify: `clients/mini-app/src/app.css`. It becomes `@import`s of the files under `src/styles/`.
  Old rules are removed as each later task replaces their screen. Until then they keep working on
  the new tokens: map `--surface`, `--text`, `--hint` → `--text-2`, `--accent`, `--accent-text` →
  `--on-accent`.
- Create: `clients/mini-app/src/telegram/useColorScheme.ts`
- Delete: `clients/mini-app/src/telegram/useThemeParams.ts`, plus its tests in `chrome.test.tsx` and
  `App.test.tsx` ("the theme is published as CSS custom properties"). They are replaced below;
  say so in the commit body.
- Modify: `clients/mini-app/src/routes.tsx` (Shell calls `useColorScheme()` instead of
  `useThemeParams()`)
- Modify: `clients/mini-app/src/telegram/runtime.ts`: remove `themeParams` from the interface and
  both implementations once nothing reads it. Update `fake-runtime.test.ts:57` to assert
  `colorScheme` instead.
- Test: `clients/mini-app/src/telegram/chrome.test.tsx`

**Interfaces:**
- Consumes: Task 1 members.
- Produces: `useColorScheme(): ColorScheme`. It sets `document.documentElement.dataset.scheme`, then
  calls `setChromeColors(PALETTE[scheme].bg)` and `setMainButtonColors({ background:
  PALETTE[scheme].accent, text: PALETTE[scheme].onAccent })`. It re-applies on `onThemeChanged` and
  unsubscribes on unmount.
- `PALETTE` is exported from `src/styles/palette.ts`: `{ light: { bg: "#F2F2F7", accent: "#19803A",
  onAccent: "#FFFFFF" }, dark: { bg: "#000000", accent: "#30D158", onAccent: "#000000" } }`. It is
  the only copy of these values in TS. The CSS has its own copy in `tokens.css`, with a comment
  pointing at the other.

- [ ] **Step 1: Write failing tests** under `describe("useColorScheme")` in `chrome.test.tsx`:
  - `"marks the document with the runtime's scheme and tints Telegram's chrome"`: fake in light;
    expect `data-scheme="light"`, `chromeColor === "#F2F2F7"`, and `mainButtonColors` equal to
    `{ background: "#19803A", text: "#FFFFFF" }`.
  - `"switching Telegram to dark re-applies everything without a remount"`:
    `act(() => fake.setColorScheme("dark"))`, then expect `data-scheme="dark"`, `chromeColor
    "#000000"`, and main button `{ background: "#30D158", text: "#000000" }`.
  - `"unmounting stops listening"`: unmount, set the scheme to dark, expect `data-scheme` still
    `"light"`.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/telegram/chrome.test.tsx`.
- [ ] **Step 3: Implement** the tokens, base CSS, palette and hook, then rewire Shell.
- [ ] **Step 4: Run `npm run verify` and `npm run build`.** Expected: green. Note the gzipped JS
  and CSS sizes that `vite build` prints. This is the baseline for Task 10.
- [ ] **Step 5: Commit**: `feat(mini-app): own light and dark palette that follows Telegram's scheme`,
  with a body naming the replaced `--tg-*` tests.

### Task 3: UI components

**Files** (create each in `clients/mini-app/src/ui/`, with its CSS in `src/styles/components.css`):
- `ListGroup.tsx`: `ListGroup({ header?: string; footer?: ReactNode; children })` renders the
  optional `.section-header` plus `<ul class="list-group">`.
- `ListRow.tsx`: `ListRow({ primary: ReactNode; secondary?: ReactNode; trailing?: ReactNode; badge?: string; onClick?: () => void; chevron?: boolean })`
  renders an `<li>`, containing a `<button>` when `onClick` is set.
- `HeroCard.tsx`: `HeroCard({ eyebrow: string; title: string; meta?: ReactNode; action?: { label: string; onClick: () => void }; icon?: ReactNode })`.
- `Badge.tsx`: `Badge({ children: string; tone?: "accent" | "neutral" | "danger" })`.
- `ProgressRing.tsx`: `ProgressRing({ fraction: number; size: number; stroke: number; label: string })`.
  An SVG with `role="img"` and `aria-label={label}`; `fraction` is clamped to 0…1.
- `CheckButton.tsx`: `CheckButton({ state: "pending" | "saving" | "logged" | "failed"; label: string; onClick?: () => void })`.
  It renders a `<button aria-label={label}>` when `pending` or `failed` (the failed one shows the
  visible text "Retry"), and a non-interactive `<span role="img" aria-label={label}>` when
  `saving` or `logged`. 44 px.
- `Icon.tsx`: `Icon({ name: "today" | "history" | "profile" | "check" | "chevron" | "close"; size?: number })`.
  Inline SVG, `aria-hidden`.
- Restyle `Spinner.tsx` (keep `role="status"` and the label text) and `ErrorBanner.tsx` (keep
  `role="alert"`, the message and the retry button name). Add `Skeleton.tsx`:
  `Skeleton({ rows: number })`, `aria-hidden`, used beside a visually hidden "Loading…" status.
- Restyle `EmptyState.tsx` (same props), and show `Skeleton` instead of `Spinner` wherever a list is
  loading (Today, History).
- Restyle `Stepper.tsx` as a −/+ capsule. Same props, same accessible names, and it calls
  `useTelegram().selectionChanged()` on each step.
- Test: `clients/mini-app/src/ui/ui.test.tsx`

**Interfaces:** Produces the components above, with exactly these props. Later tasks use nothing else
from `src/ui/`.

- [ ] **Step 1: Write failing tests** in `ui.test.tsx`:
  - `"CheckButton is one tappable control while pending and none once logged"`: pending with label
    "Log working set 1": `getByRole("button", { name: "Log working set 1" })`, and clicking calls
    `onClick`. Logged: `queryByRole("button")` is null and `getByRole("img", { name: "Log working set 1" })`
    exists. Failed: the button is named by its label and shows the text "Retry".
  - `"ProgressRing clamps and labels"`: `fraction={1.7}` gives a stroke offset of 0 (full).
    `fraction={-1}` gives an empty ring. `getByRole("img", { name: "2 of 3 workouts" })`.
  - `"ListRow is a button only when it does something"`.
  - `"Stepper reports a selection haptic per step"`: in a fake-runtime wrapper, two "Increase"
    clicks make `selections === 2`.
- [ ] **Step 2: Run and see them fail.** Run `npx vitest run src/ui`.
- [ ] **Step 3: Implement the components and their CSS** (spec §5 shapes and motion).
- [ ] **Step 4: Run `npm run verify`.** The existing Stepper and ErrorBanner assertions elsewhere
  still pass unchanged.
- [ ] **Step 5: Commit**: `feat(mini-app): design-system components`.

### Task 4: Shell, tab bar and tab-root navigation

**Files:**
- Create: `clients/mini-app/src/ui/TabBar.tsx`:
  `TabBar({ tabs: { path: string; label: string; icon: IconName }[]; activePath: string; onSelect: (path: string) => void })`.
  It renders a `<nav aria-label="Main">`. Each tab is a button with `aria-current="page"` when
  active.
- Modify: `clients/mini-app/src/routes.tsx`:
  - Export `TAB_ROOTS = ["/", "/history", "/profile"] as const`.
  - Shell computes `atTabRoot = TAB_ROOTS.includes(pathname)`. The Back button shows only when
    `!atTabRoot`, and TabBar renders only when `atTabRoot`.
  - Selecting a tab navigates with `replace: true`, so the tabs never stack history.
  - The pushed-screen slide-in class goes on the outlet wrapper when `!atTabRoot`. Tab changes
    crossfade over 150 ms. Both are off under reduced motion.
  - The tab bar is translucent with `backdrop-filter: blur(20px)` and a solid `--surface`
    fallback. It pads its bottom by `max(env(safe-area-inset-bottom), var(--tg-safe-area-inset-bottom, 0px))`.
    Confirm in the loaded `telegram-web-app.js` which safe-area variables it sets.
- Test: `clients/mini-app/src/App.test.tsx`

**Interfaces:** Consumes `Icon`. Produces `TAB_ROOTS`, which the next project extends with
`/programs`.

- [ ] **Step 1: Write failing tests** in `App.test.tsx`, beside the existing back-button tests (keep
  them):
  - `"every tab root hides the Back button and shows the tab bar"`: for each of `/`, `/history` and
    `/profile`: `backButton.visible === false`, and `getByRole("navigation", { name: "Main" })`.
  - `"pushed screens hide the tab bar and show Back"`: at `/programs/{id}/days/{dayId}`, no `Main`
    navigation, and `backButton.visible === true`.
  - `"switching tabs does not stack history"`: Today → History → Profile via the tab buttons. The
    Back button stays hidden, and the active tab has `aria-current="page"`.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npm run verify`.**
- [ ] **Step 5: Commit**: `feat(mini-app): tab bar for Today, History and Profile`.

### Task 5: Today: the decisions as pure functions

**Files:**
- Create: `clients/mini-app/src/today/weekWindow.ts`:
  `weekWindow(now: Date): { start: Date; end: Date }`. Local Monday 00:00:00.000 to the next local
  Monday 00:00 (exclusive).
- Create: `clients/mini-app/src/today/weekProgress.ts`:
  `weekProgress(sessions: SessionSummary[], days: ProgramDay[], now: Date): { done: number; planned: number | null }`.
  `done` counts sessions with `status === "Completed"` whose `startedAt` is in `weekWindow(now)`.
  `planned` is the number of days with a non-null `dayOfWeek`, or `null` when there are none.
- Create: `clients/mini-app/src/today/orderWeek.ts`:
  `orderWeek(days: ProgramDay[]): ProgramDay[]`. Scheduled days Monday→Sunday (ties by `order`),
  then unscheduled days by `order`.
- Create: `clients/mini-app/src/today/chooseHero.ts`. Its result is a union:
  - `{ kind: "resume"; session: Session }`
  - `{ kind: "doneToday"; session: SessionSummary; next: ProgramDay | null }`
  - `{ kind: "today"; day: ProgramDay }`
  - `{ kind: "restDay"; next: ProgramDay }`
  - `{ kind: "unscheduled" }`
  - `{ kind: "noProgram" }`

  Its signature is `chooseHero(input: { current: Session | null; program: Program | null; weekSessions: SessionSummary[]; now: Date }): Hero`,
  checked in the spec's order (a)–(f).
  - "Done today" is a `Completed` session whose `completedAt` local date equals `now`'s local
    date.
  - `next` is the first scheduled day *after* today's weekday, wrapping round the week.
  - `restDay` only arises when some day is scheduled.
  - It reuses `weekdayIndexOf` from `todaysDay.ts`.
- Keep `todaysDay.ts` and its tests. `chooseHero` builds on `pickTodaysDay`.
- Test: `clients/mini-app/src/today/today.test.ts`

All dates in tests are built with local-time constructors (`new Date(2026, 11, 20, 23, 30)`), so
they pass in any time zone.

- [ ] **Step 1: Write failing tests**:
  - `weekWindow`: Wed 17 Dec 2026 → start Mon 15 Dec 00:00, end Mon 22 Dec 00:00. Sun 21 Dec 23:59
    → same window. Mon 22 Dec 00:00 → the next week.
  - `weekProgress`: the Mon/Wed/Fri program with two completed sessions this week, one abandoned
    this week and one completed last Sunday 23:30 gives `{ done: 2, planned: 3 }`. A session started
    Sun 21 Dec 23:30 and completed Mon 00:40 counts in the 15–21 Dec week. With no weekdays,
    `planned === null`.
  - `orderWeek`: the days `[Fri(order 0), null(order 1), Mon(order 2)]` come out as `[Mon, Fri, null]`.
  - `chooseHero`, one case per kind, plus:
    - a current session beats a finished one;
    - "done today" beats "today";
    - a session completed yesterday does not count as done today;
    - `next` wraps from Friday to Monday;
    - an abandoned session today is not "done", and the hero is "today".
- [ ] **Step 2: Run and see them fail.** Run `npx vitest run src/today`.
- [ ] **Step 3: Implement the four functions.**
- [ ] **Step 4: Run `npm run verify`.**
- [ ] **Step 5: Commit**: `feat(mini-app): decide Today's hero and weekly progress`.

### Task 6: Today screen and the day-label lookup

**Files:**
- Modify: `clients/mini-app/src/api/queries.ts`. Add `useWeekSessions(now: Date): UseQueryResult<SessionSummary[]>`.
  It calls `GET /sessions?from=<start ISO>&to=<end ISO>&page=1&pageSize=50`, with the bounds from
  `weekWindow` serialised by `toISOString()`. The backend filters `StartedAt >= from` and
  `StartedAt <= to`.
- Modify: `clients/mini-app/src/api/queryKeys.ts`: add `qk.weekSessions(startIso: string)`.
  Completing a session must invalidate it. Add it to the completion mutation's invalidations in
  `mutations.ts`.
- Create: `clients/mini-app/src/today/useDayLabel.ts`:
  `useDayLabel(programId: string | null, dayId: string | null): string`. It returns the day's label
  through `useProgram`, or `"Workout"` when either id is null, the day is missing or the program is
  unavailable.
- Modify: `clients/mini-app/src/today/TodayScreen.tsx`. Rewrite it to spec §6.1:
  - a large title "Today" and the long date;
  - the hero from `chooseHero`;
  - a "THIS WEEK" group (or "YOUR WORKOUTS" for `unscheduled`) with a ProgressRing row labelled
    `"{done} of {planned} workouts"`, or the text `"{done} workouts this week"` when `planned`
    is null;
  - the `orderWeek` rows, with `Badge` "Today" on today's row.

  Same props, minus `onOpenHistory` and `onOpenProfile`, which move to the tab bar. Update
  `TodayRoute`.
- Modify: `clients/mini-app/test/msw/handlers.ts`: `GET /api/sessions` honours `from`/`to` on
  `startedAt`, like the real API.
- Test: `clients/mini-app/src/screens.test.tsx` ("the Today screen" block)

**Interfaces:** Consumes Task 3 components, Task 5 functions and `useProgram`. Produces
`useDayLabel`, which Task 7 uses.

- [ ] **Step 1: Update and add tests.** Keep every existing Today assertion's intent:
  - The days are listed and today's is labelled "Today".
  - "Resume workout" leads when a session is open. Its "in progress" text check becomes the
    `Badge` "In progress", same intent.
  - No Resume on 204.
  - The ids are reported on resume and on a day tap.
  - Guidance shows with no program.

  New:
  - `"the hero offers View workout for today's day and opens its preview"`;
  - `"after finishing today's workout the hero says Done for today and names the next day"`
    (MSW returns a completed session today);
  - `"a program without weekdays shows no hero and lists YOUR WORKOUTS"`;
  - `"the week ring reads 1 of 2 workouts"`.

  Pin "now" with `vi.setSystemTime(new Date(2026, 11, 15, 9, 0))` (a Monday) where the weekday
  matters, and restore it after.
- [ ] **Step 2: Run and see the new ones fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npm run verify`.** The `App.test` critical path still finds "Push day". Its
  later `getByText("MyGym")` after Finish checks that Finish returns to Today. Change it to
  `getByRole("heading", { name: "Today" })` (same intent; the "MyGym" heading is gone).
- [ ] **Step 5: Commit**: `feat(mini-app): redesigned Today with a hero and weekly progress`.

### Task 7: Session screen, CheckButton and the rest pill

**Files:**
- Modify: `clients/mini-app/src/session/SessionScreen.tsx`:
  - the title comes from `useDayLabel(data.programId, data.programDayId)`;
  - the subhead reads `"{elapsed} · {logged} of {prescribed} working sets"`;
  - a progress bar (`role="progressbar"`, `aria-valuenow`, `aria-valuemax`) sits under it;
  - the read-only state shows a `Badge` with the status.
- Modify: `clients/mini-app/src/session/ExerciseCard.tsx`:
  - restyled per §6.3;
  - the target line reads `"3 × 8–10 · rest 2–3 min"` (en dash, "min");
  - the collapsed card shows a check icon when every prescribed set is logged.
- Modify: `clients/mini-app/src/session/SetRow.tsx`:
  - "Log" becomes `CheckButton`, labelled `` `Log ${position}` `` (e.g. "Log working set 1"),
    with state `pending | saving (inFlight) | logged | failed`;
  - "Not saved" stays as visible text;
  - the numbers render at the Big-number size;
  - CSS: the text column gets `min-width: 0` and wraps; CheckButton gets `flex: none`
    (Review Focus 4).
- Rename: `RestTimerBar.tsx` → `RestTimerPill.tsx` (`RestTimerPill()`). It shows a floating pill
  with a 36 px `ProgressRing`, the text `"Rest 1:47"` / `"Rest done"`, the exercise name, and the
  dismiss button "Dismiss rest timer". The `.screen` bottom padding is its height plus the safe
  area.
- Expanding a card animates its height, and the animation is off under reduced motion.
- Haptics: `useTelegram().impact("light")` when a set is logged (in the row's log handler) and
  `notifyError()` when a log fails. The fail path lives in `mutations.ts` `useLogSet` `onError`,
  through a callback option rather than importing the runtime into the data layer.
- Tests: `clients/mini-app/src/session/SessionScreen.test.tsx`, `clients/mini-app/src/App.test.tsx`

- [ ] **Step 1: Update the queries in existing tests, not their assertions.**
  - `getByRole("button", { name: "Log" })` within a row becomes
    `getByRole("button", { name: /^Log working set 1$/ })` (or the matching warm-up / ordinal).
  - The `.rest-bar__exercise` selector becomes `.rest-pill__exercise`.
  - `"1 / 6 working sets"` becomes `/1 of 6 working sets/`.
  - `/target 3 × 8-10/` becomes `/3 × 8–10/`, and `/rest 2-3m/` becomes `/rest 2–3 min/`.
- [ ] **Step 2: Add the new failing tests**:
  - `"logging a set gives a light haptic tap"` (`impacts === 1`);
  - `"a failed save gives an error haptic and keeps Retry visible"` (MSW 500 once;
    `errorNotifications === 1`; the button named "Log working set 1" shows "Retry"; "Not saved"
    visible);
  - `"the title is the program day's label"` ("Push day");
  - `"an ad-hoc session is titled Workout"`;
  - `"progress bar reports logged of prescribed working sets"`.
- [ ] **Step 3: Run `npx vitest run src/session src/App.test.tsx`.** Expected: the new ones FAIL,
  and the updated ones fail only on the not-yet-built markup.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run `npm run verify`.**
- [ ] **Step 6: Commit**: `feat(mini-app): redesigned workout screen with one-tap check buttons and a rest pill`.

### Task 8: Day preview and History

**Files:**
- Modify: `clients/mini-app/src/preview/DayPreviewScreen.tsx`:
  - restyled per §6.2: a Title, a meta line `"{n} exercises · {sets} working sets"`, and one card
    per exercise;
  - the target line reads `"3 × 8–10 · rest 2–3 min"`;
  - a `"Working  80 kg"` row, or `"—"` when there is no suggestion;
  - warm-up rows such as `"20 kg × 10"`, with optional steps marked by a `Badge` "optional";
  - notes.
- Modify: `clients/mini-app/src/history/HistoryScreen.tsx`:
  - month groups (`ListGroup` header from `toLocaleDateString(undefined, { month: "long", year: "numeric" })`,
    upper-cased by CSS);
  - rows with primary `"Tue 16 Dec"` and secondary `"54 min · 18 sets"` (duration only when
    `completedAt` is set);
  - `Badge` "In progress" or "Abandoned";
  - "Load more" stays a button with that name;
  - the large title "History".
- Test: `clients/mini-app/src/screens.test.tsx`

- [ ] **Step 1: Update the queries for the new copy, keeping the values.** The preview warm-up
  assertion keeps the weights 20/40/62.5 kg, the reps 10/5/3 and the optional marker on the third,
  asserted per row. The target keeps `3 × 8–10`, and the working weight keeps 80 kg. The dash case
  is unchanged.
- [ ] **Step 2: Add `"history groups sessions by month and shows duration"`** (fixture: 20 Nov
  09:00–10:12 → "72 min · 6 sets" under "November 2026").
- [ ] **Step 3: Run and see them fail. Implement. Run `npm run verify`.**
- [ ] **Step 4: Commit**: `feat(mini-app): redesigned day preview and history`.

### Task 9: Profile as a settings tab

**Files:**
- Modify: `clients/mini-app/src/profile/ProfileScreen.tsx`:
  - grouped settings rows with every existing field, the same names and the same accessible labels
    (`combobox` "Weight unit", the `spinbutton`s);
  - unit as a two-option segmented control that stays a native `<select>` underneath
    (visually styled);
  - `isDirty = JSON.stringify(draft) !== JSON.stringify(toDraft(profile.data))`;
  - the Main button "Save" `visible: isDirty`;
  - on success: reset the draft from the response, show `role="status"` "Saved" for 2 s, and stay;
  - prop `onSaved` removed. Update `ProfileRoute`.
- Test: `clients/mini-app/src/screens.test.tsx` ("the Profile screen" block)

- [ ] **Step 1: Write failing tests**:
  - `"Save appears only once something changed"`;
  - `"changing a field back hides Save again"` (Review Focus 5);
  - `"saving stays on Profile and confirms with Saved"`.

  This replaces the old navigate-to-Today expectation; the commit body says why (Profile is a tab
  now). The full-replace, unit, time-zone-error and bounds tests stay as they are. Where they
  clicked Save without editing first, they now edit a field first. Say so in the commit.
- [ ] **Step 2: Run, see them fail, implement, then run `npm run verify`.**
- [ ] **Step 3: Commit**: `feat(mini-app): profile as a settings tab with save-when-changed`.

### Task 10: Shared states, screenshots, docs

**Files:**
- Modify: `clients/mini-app/src/main.tsx`. The outside-Telegram message renders inside a centred
  card (`screen screen--centred` + `.card`) with the app name "MyGym". The text is unchanged. It
  must not depend on React (it runs when the runtime fails).
- Modify: `clients/mini-app/src/app.css`. Remove every rule no longer referenced. Check with
  `grep -rho 'className="[^"]*"' src | tr ' "' '\n' | sort -u` against the selectors.
- Modify: `clients/mini-app/test/msw/browser.ts`. Read `?scenario=` once at start-up and apply
  `worker.use(...)` overrides for:
  - `resume`, `done-today`, `today`, `rest-day`, `unscheduled`, `no-program`;
  - `live-session` (one set logged, timer running);
  - `long-names` (Review Focus 4);
  - `error`.

  This is dev-only (MSW is never in the production bundle). Default: the existing fixtures.
- Create (not committed): a scratchpad script that starts `VITE_USE_MSW=1 VITE_TELEGRAM_FAKE=1 npm
  run dev` and screenshots each scenario plus `/history` and `/profile`. It uses headless Edge at
  390×844, in light and dark (the fake follows `prefers-color-scheme`; use
  `--force-dark-mode` / `--blink-settings=preferredColorScheme=0|1`).
- Modify docs:
  - `docs/superpowers/specs/2026-11-23-mygym-mini-app-design.md`: add an Amendments line saying §5
    "follow the user's Telegram theme" is superseded by the 2026-12-17 redesign;
  - `clients/mini-app/README.md`: the `?scenario=` list;
  - `docs/superpowers/HANDOFF.md`: test count, the redesign state, next steps.

- [ ] **Step 1: Implement the scenarios and the main.tsx card. Run `npm run verify` and
  `npm run build`.** Compare the gzipped sizes with the Task 2 baseline. Expected growth: a few kB at
  most.
- [ ] **Step 2: Take the screenshots** and look at each one: contrast, wrapping, safe-area padding,
  nothing hidden behind the pill or the tab bar. Fix what is wrong (in the owning task's files),
  then re-run verify.
- [ ] **Step 3: Commit**: `feat(mini-app): screenshot scenarios and the restyled launch message`,
  then the docs commit `docs: record the Mini App redesign`. Push after CI-equivalent checks pass
  locally.
- [ ] **Step 4: Release gate (not code).**
  1. A read-only `architect` review of the whole change against the spec.
  2. Send the screenshots to the owner and get their approval.
  3. Build and ship the **web image only**. Retag the API image, per HANDOFF "Rebuild only what
     changed".
  4. The owner checks it in Telegram on their phone, and the server log shows their launch
     (`POST /api/auth/telegram` → 200 from the Telegram UA).
  5. Update HANDOFF's "What runs".
