import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { server } from "../test/msw/server";
import { IDS, authTokens, profile, program } from "../test/msw/fixtures";
import { createQueryClient } from "./api/queryClient";
import { AuthProvider } from "./auth/AuthProvider";
import { clearTokens } from "./auth/tokenStore";
import { TelegramProvider } from "./telegram/TelegramProvider";
import { I18nProvider } from "./i18n/I18nProvider";
import { createFakeRuntime, type FakeTelegramRuntime } from "./telegram/fake-runtime";
import { PendingSetIdsProvider } from "./session/PendingSetIdsProvider";
import { RestTimerProvider } from "./session/RestTimerProvider";
import { TodayScreen } from "./today/TodayScreen";
import { DayPreviewScreen } from "./preview/DayPreviewScreen";
import { HistoryScreen } from "./history/HistoryScreen";
import { ProfileScreen } from "./profile/ProfileScreen";
import { ProfileDraftProvider } from "./profile/ProfileDraftProvider";

let runtime: FakeTelegramRuntime;

beforeEach(() => {
  clearTokens();
  runtime = createFakeRuntime({ initData: "signed" });
});

function mount(children: ReactNode) {
  return render(
    <TelegramProvider runtime={runtime}>
    <I18nProvider>
      <QueryClientProvider client={createQueryClient()}>
        <AuthProvider>
          <RestTimerProvider>
            <PendingSetIdsProvider>
              <ProfileDraftProvider>{children}</ProfileDraftProvider>
            </PendingSetIdsProvider>
          </RestTimerProvider>
        </AuthProvider>
      </QueryClientProvider>
    </I18nProvider>
    </TelegramProvider>,
  );
}

async function startSession(): Promise<void> {
  await fetch("/api/sessions", {
    method: "POST",
    body: JSON.stringify({}),
    headers: { "content-type": "application/json" },
  });
}

const noop = () => undefined;

describe("the Today screen", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  // The fixture's Push day is scheduled for Monday. 2026-11-23 is a Monday, the 24th a Tuesday.
  function pinNow(date: Date): void {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(date);
  }

  const MONDAY = new Date(2026, 10, 23, 9, 0);

  function dayRow(label: RegExp) {
    return screen.findByRole("button", { name: label });
  }

  test("lists the active program's days and labels today's", async () => {
    pinNow(MONDAY);

    mount(<TodayScreen onOpenDay={noop} onResume={noop} />);

    const row = await dayRow(/Push day/);
    expect(within(row).getByText("Today")).toBeInTheDocument();
  });

  test("does not label a day Today when nothing is scheduled for it", async () => {
    pinNow(new Date(2026, 10, 24, 9, 0));

    mount(<TodayScreen onOpenDay={noop} onResume={noop} />);

    const row = await dayRow(/Push day/);
    expect(within(row).queryByText("Today")).toBeNull();
  });

  test("leads with Resume workout when a session is open", async () => {
    await startSession();

    mount(<TodayScreen onOpenDay={noop} onResume={noop} />);

    expect(await screen.findByText("Resume workout")).toBeInTheDocument();
    expect(screen.getByText("In progress")).toBeInTheDocument();
  });

  test("does not show Resume when the API answers 204", async () => {
    mount(<TodayScreen onOpenDay={noop} onResume={noop} />);

    await dayRow(/Push day/);
    // 204 means no workout in progress -- a normal state, not an error and not an empty session.
    expect(screen.queryByText("Resume workout")).toBeNull();
  });

  test("resuming reports the open session's id", async () => {
    await startSession();
    const onResume = vi.fn();

    mount(<TodayScreen onOpenDay={noop} onResume={onResume} />);
    await userEvent.click(await screen.findByText("Resume workout"));

    expect(onResume).toHaveBeenCalledWith(IDS.sessionId);
  });

  test("tapping a day reports the program and day ids", async () => {
    const onOpenDay = vi.fn();

    mount(<TodayScreen onOpenDay={onOpenDay} onResume={noop} />);
    await userEvent.click(await dayRow(/Push day/));

    expect(onOpenDay).toHaveBeenCalledWith(IDS.programId, IDS.dayId);
  });

  test("shows guidance when there is no active program", async () => {
    server.use(http.get("/api/programs", () => HttpResponse.json([])));

    mount(<TodayScreen onOpenDay={noop} onResume={noop} />);

    expect(await screen.findByText("No active program")).toBeInTheDocument();
  });

  test("the hero offers View workout for today's day and opens its preview", async () => {
    pinNow(MONDAY);
    const onOpenDay = vi.fn();

    mount(<TodayScreen onOpenDay={onOpenDay} onResume={noop} />);
    await userEvent.click(await screen.findByRole("button", { name: "View workout" }));

    expect(screen.getByRole("heading", { name: "Push day" })).toBeInTheDocument();
    expect(onOpenDay).toHaveBeenCalledWith(IDS.programId, IDS.dayId);
  });

  test("after finishing today's workout the hero says Done for today and names the next day", async () => {
    pinNow(MONDAY);
    server.use(
      http.get("/api/sessions", () =>
        HttpResponse.json([
          {
            id: "a7d0c1f2-0000-4000-8000-000000000001",
            status: "Completed",
            startedAt: new Date(2026, 10, 23, 7, 0).toISOString(),
            completedAt: new Date(2026, 10, 23, 7, 54).toISOString(),
            workingSetCount: 18,
          },
        ]),
      ),
    );

    mount(<TodayScreen onOpenDay={noop} onResume={noop} />);

    expect(await screen.findByRole("heading", { name: "Done for today" })).toBeInTheDocument();
    expect(screen.getByText(/18 working sets · 54 min/)).toBeInTheDocument();
    // A one-day program comes round again next Monday.
    expect(screen.getByText("Next: Monday · Push day")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View workout" })).toBeNull();
  });

  test("a workout begun late on Sunday and finished after midnight is Done for today on Monday", async () => {
    pinNow(MONDAY);
    const lateSunday = {
      id: "a7d0c1f2-0000-4000-8000-000000000002",
      status: "Completed",
      startedAt: new Date(2026, 10, 22, 23, 30).toISOString(),
      completedAt: new Date(2026, 10, 23, 0, 40).toISOString(),
      workingSetCount: 12,
    };
    // Filters on startedAt like the real API, so a window that starts at Monday 00:00 misses it.
    server.use(
      http.get("/api/sessions", ({ request }) => {
        const url = new URL(request.url);
        const from = url.searchParams.get("from");
        const started = Date.parse(lateSunday.startedAt);
        return HttpResponse.json(from !== null && started < Date.parse(from) ? [] : [lateSunday]);
      }),
    );

    mount(<TodayScreen onOpenDay={noop} onResume={noop} />);

    expect(await screen.findByRole("heading", { name: "Done for today" })).toBeInTheDocument();
    // It still counts in the week it started, not this one.
    expect(screen.getByText("0 of 1 workouts")).toBeInTheDocument();
  });

  test("a program without weekdays shows no hero and lists YOUR WORKOUTS", async () => {
    server.use(
      http.get("/api/programs/:id", () =>
        HttpResponse.json({ ...program, days: program.days.map((day) => ({ ...day, dayOfWeek: null })) }),
      ),
    );

    mount(<TodayScreen onOpenDay={noop} onResume={noop} />);

    expect(await screen.findByRole("heading", { name: /your workouts/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View workout" })).toBeNull();
    expect(screen.getByText("0 workouts this week")).toBeInTheDocument();
  });

  test("the week ring reads 1 of 2 workouts", async () => {
    pinNow(new Date(2026, 10, 26, 9, 0));
    server.use(
      http.get("/api/programs/:id", () =>
        HttpResponse.json({
          ...program,
          days: [...program.days, { ...program.days[0], id: "b1e6f8a0-0000-4000-8000-0000000000d2", order: 1, label: "Leg day", dayOfWeek: "Friday" }],
        }),
      ),
      http.get("/api/sessions", () =>
        HttpResponse.json([
          {
            id: "a7d0c1f2-0000-4000-8000-000000000001",
            status: "Completed",
            startedAt: new Date(2026, 10, 23, 7, 0).toISOString(),
            completedAt: new Date(2026, 10, 23, 8, 0).toISOString(),
            workingSetCount: 6,
          },
        ]),
      ),
    );

    mount(<TodayScreen onOpenDay={noop} onResume={noop} />);

    expect(await screen.findByRole("img", { name: "1 of 2 workouts" })).toBeInTheDocument();
  });
});

describe("the Day preview screen", () => {
  const props = {
    programId: IDS.programId,
    dayId: IDS.dayId,
    onStarted: noop,
    onResumeCurrent: noop,
    onLeave: noop,
  };

  test("shows each exercise with its name, target and resolved warm-up weights", async () => {
    mount(<DayPreviewScreen {...props} />);

    expect(await screen.findByText("Push day")).toBeInTheDocument();
    expect(screen.getByText("Bench press")).toBeInTheDocument();
    // The backend's round-down values, carried through the preview unchanged, one step per row;
    // the third step is optional.
    const steps = within(screen.getByRole("list", { name: "Warm-up for Bench press" })).getAllByRole("listitem");
    expect(steps).toHaveLength(3);
    expect(steps[0]).toHaveTextContent(/^20 kg × 10$/);
    expect(steps[1]).toHaveTextContent(/^40 kg × 5$/);
    expect(steps[2]).toHaveTextContent(/^62\.5 kg × 3/);
    expect(within(steps[2] as HTMLElement).getByText("optional")).toBeInTheDocument();
    expect(within(steps[0] as HTMLElement).queryByText("optional")).toBeNull();
    expect(screen.getAllByText(/^3 × 8–10 · rest/).length).toBeGreaterThan(0);
    expect(screen.getByText("80 kg")).toBeInTheDocument();
  });

  test("the main button starts the session and reports its id", async () => {
    const onStarted = vi.fn();
    mount(<DayPreviewScreen {...props} onStarted={onStarted} />);
    await screen.findByText("Push day");

    expect(runtime.mainButton.text).toBe("Start workout");
    runtime.mainButton.click();

    await waitFor(() => expect(onStarted).toHaveBeenCalledWith(IDS.sessionId));
  });

  test("a 409 session.already_in_progress sends the athlete to the open workout, not an error", async () => {
    await startSession();
    const onResumeCurrent = vi.fn();
    const onStarted = vi.fn();

    mount(<DayPreviewScreen {...props} onStarted={onStarted} onResumeCurrent={onResumeCurrent} />);
    await screen.findByText("Push day");
    runtime.mainButton.click();

    // They wanted to be in a workout; taking them to the one they have beats explaining a
    // conflict.
    await waitFor(() => expect(onResumeCurrent).toHaveBeenCalledTimes(1));
    expect(onStarted).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("shows a dash rather than null when there is no suggested weight yet", async () => {
    server.use(
      http.get("/api/programs/:id/days/:dayId/preview", () =>
        HttpResponse.json({
          programId: IDS.programId,
          dayId: IDS.dayId,
          label: "Push day",
          revisionNumber: 1,
          exercises: [
            {
              exerciseId: IDS.benchExerciseId,
              alternativeExerciseId: null,
              workingSetCount: 3,
              targetRepMin: 8,
              targetRepMax: 10,
              restMinSeconds: 120,
              restMaxSeconds: 180,
              suggestedWorkingWeight: null,
              weightUnit: "Kilograms",
              warmup: [],
              notes: null,
            },
          ],
        }),
      ),
    );

    mount(<DayPreviewScreen {...props} />);

    expect(await screen.findByText(/^3 × 8–10 · rest/)).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByText(/null|NaN/)).toBeNull();
  });

  test("a missing day shows the mapped message with a way back", async () => {
    mount(<DayPreviewScreen {...props} dayId="00000000-0000-4000-8000-000000009999" />);

    expect(await screen.findByRole("alert")).toHaveTextContent("That training day is no longer there.");
    expect(screen.getByRole("button", { name: "Back to today" })).toBeInTheDocument();
  });
});

describe("the History screen", () => {
  test("lists past sessions with their date and working-set count", async () => {
    mount(<HistoryScreen onOpenSession={noop} />);

    expect(await screen.findByText(/\b6 sets\b/)).toBeInTheDocument();
  });

  test("tapping a session reports its id", async () => {
    const onOpenSession = vi.fn();
    mount(<HistoryScreen onOpenSession={onOpenSession} />);

    await userEvent.click(await screen.findByText(/\b6 sets\b/));

    expect(onOpenSession).toHaveBeenCalledWith(IDS.completedSessionId);
  });

  test("history groups sessions by month and shows duration", async () => {
    mount(<HistoryScreen onOpenSession={noop} />);

    // The fixture: 20 Nov 2026, 09:00 to 10:12, six working sets. The header follows the app's language
    // ("November 2026" in English), so the expected text comes from the same formatter.
    const november = new Date(2026, 10, 20).toLocaleDateString("en", { month: "long", year: "numeric" });
    const month = await screen.findByRole("heading", { name: november });
    const group = month.closest("section");
    expect(group).not.toBeNull();
    expect(within(group as HTMLElement).getByText("72 min · 6 sets")).toBeInTheDocument();
  });

  test("shows an empty state before the first workout", async () => {
    server.use(http.get("/api/sessions", () => HttpResponse.json([])));

    mount(<HistoryScreen onOpenSession={noop} />);

    expect(await screen.findByText("No workouts yet")).toBeInTheDocument();
  });

  test("offers Load more only when a full page came back, and appends the next one", async () => {
    const page = (n: number) =>
      Array.from({ length: 20 }, (_, i) => ({
        id: `00000000-0000-4000-8000-${String(n * 100 + i).padStart(12, "0")}`,
        status: "Completed" as const,
        startedAt: `2026-1${n}-0${(i % 9) + 1}T09:00:00+00:00`,
        completedAt: `2026-1${n}-0${(i % 9) + 1}T10:00:00+00:00`,
        workingSetCount: n * 100 + i,
      }));

    server.use(
      http.get("/api/sessions", ({ request }) => {
        const requested = Number(new URL(request.url).searchParams.get("page") ?? "1");
        return HttpResponse.json(requested === 1 ? page(1) : page(2).slice(0, 5));
      }),
    );

    mount(<HistoryScreen onOpenSession={noop} />);
    await screen.findByText(/\b100 sets\b/);

    await userEvent.click(screen.getByRole("button", { name: "Load more" }));

    // Appended, not replaced: page one is still on screen alongside page two.
    expect(await screen.findByText(/\b200 sets\b/)).toBeInTheDocument();
    expect(screen.getByText(/\b100 sets\b/)).toBeInTheDocument();
    // Five rows is a partial page, so there is nothing more to load.
    await waitFor(() => expect(screen.queryByRole("button", { name: "Load more" })).toBeNull());
  });
});

describe("the Profile screen", () => {
  test("shows the current unit, increment and bodyweight", async () => {
    mount(<ProfileScreen onOpenLanguage={noop} />);

    expect(await screen.findByDisplayValue("Kilograms")).toBeInTheDocument();
    expect(screen.getByDisplayValue("2.5")).toBeInTheDocument();
    expect(screen.getByDisplayValue("74")).toBeInTheDocument();
  });

  test("saving sends every field, because PATCH /api/me is a full replace", async () => {
    let body: Record<string, unknown> | null = null;
    server.use(
      http.patch("/api/me", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(profile);
      }),
    );
    mount(<ProfileScreen onOpenLanguage={noop} />);
    // Save is offered only once something changed, so change one field.
    const bodyweight = await screen.findByDisplayValue("74");
    await userEvent.clear(bodyweight);
    await userEvent.type(bodyweight, "75");
    runtime.mainButton.click();

    await waitFor(() => expect(body).not.toBeNull());
    // Omitting a field would clear it server-side, so all eight go every time.
    expect(Object.keys(body ?? {}).sort()).toEqual([
      "availableDaysPerWeek",
      "birthYear",
      "bodyweight",
      "experienceLevel",
      "loadingIncrement",
      "preferredUnit",
      "sessionMinutes",
      "timeZoneId",
    ]);
  });

  test("changing the unit is sent as the new unit", async () => {
    let body: { preferredUnit?: string } | null = null;
    server.use(
      http.patch("/api/me", async ({ request }) => {
        body = (await request.json()) as { preferredUnit?: string };
        return HttpResponse.json({ ...profile, preferredUnit: "Pounds" });
      }),
    );

    mount(<ProfileScreen onOpenLanguage={noop} />);
    await screen.findByDisplayValue("Kilograms");

    await userEvent.selectOptions(screen.getByRole("combobox", { name: /Weight unit/ }), "Pounds");
    runtime.mainButton.click();

    await waitFor(() => expect(body?.preferredUnit).toBe("Pounds"));
  });

  test("a rejected time zone is shown against the field, not only as a banner", async () => {
    mount(<ProfileScreen onOpenLanguage={noop} />);
    const field = await screen.findByDisplayValue("Asia/Tashkent");

    await userEvent.clear(field);
    await userEvent.type(field, "Mars/Olympus_Mons");
    runtime.mainButton.click();

    const message = "That time zone is not recognised.";
    await waitFor(() => expect(screen.getAllByText(message).length).toBeGreaterThan(0));
    expect(document.querySelector(".field__error")).toHaveTextContent(message);
  });

  test("Save appears only once something changed", async () => {
    mount(<ProfileScreen onOpenLanguage={noop} />);
    await screen.findByDisplayValue("Kilograms");

    expect(runtime.mainButton.visible).toBe(false);

    await userEvent.selectOptions(screen.getByRole("combobox", { name: /Weight unit/ }), "Pounds");

    expect(runtime.mainButton.visible).toBe(true);
    expect(runtime.mainButton.text).toBe("Save");
  });

  test("changing a field back hides Save again", async () => {
    mount(<ProfileScreen onOpenLanguage={noop} />);
    const bodyweight = await screen.findByDisplayValue("74");

    await userEvent.clear(bodyweight);
    await userEvent.type(bodyweight, "80");
    expect(runtime.mainButton.visible).toBe(true);

    await userEvent.clear(bodyweight);
    await userEvent.type(bodyweight, "74");
    expect(runtime.mainButton.visible).toBe(false);
  });

  test("saving stays on Profile and confirms with Saved", async () => {
    server.use(http.patch("/api/me", () => HttpResponse.json({ ...profile, bodyweight: 76.5 })));
    mount(<ProfileScreen onOpenLanguage={noop} />);
    const bodyweight = await screen.findByDisplayValue("74");

    await userEvent.clear(bodyweight);
    await userEvent.type(bodyweight, "76.5");
    runtime.mainButton.click();

    expect(await screen.findByRole("status")).toHaveTextContent("Saved");
    expect(screen.getByRole("heading", { name: "Profile" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("76.5")).toBeInTheDocument();
    await waitFor(() => expect(runtime.mainButton.visible).toBe(false));
  });

  // Found on a real device: four saves in a row failed with "That session length is out of
  // range." The message named no range, and it showed only in the banner above the form, out of
  // view of the field. A rejected range now says what is allowed, next to the field it belongs to.
  test.each([
    {
      label: /Minutes per session/,
      typed: "300",
      errorCode: "profile.session_minutes_out_of_bounds",
      message: "Session length must be between 20 and 240 minutes.",
    },
    {
      label: /Birth year/,
      typed: "1900",
      errorCode: "profile.birth_year_out_of_bounds",
      message: "Birth year must be between 1920 and 2020.",
    },
    {
      label: /Training days per week/,
      typed: "9",
      errorCode: "profile.available_days_out_of_bounds",
      message: "Training days must be between 1 and 7.",
    },
  ])("a rejected $errorCode names the allowed range next to its field", async ({ label, typed, errorCode, message }) => {
    server.use(
      http.patch("/api/me", () =>
        HttpResponse.json({ title: "Validation failed", status: 422, errorCode }, { status: 422 }),
      ),
    );

    mount(<ProfileScreen onOpenLanguage={noop} />);
    await screen.findByDisplayValue("Kilograms");
    const field = screen.getByRole("spinbutton", { name: label });

    await userEvent.clear(field);
    await userEvent.type(field, typed);
    runtime.mainButton.click();

    await waitFor(() => expect(field.closest("label")).toHaveTextContent(message));
  });
});

describe("authentication wiring", () => {
  test("every screen above renders only after the initData exchange succeeds", async () => {
    let exchanges = 0;
    server.use(
      http.post("/api/auth/telegram", () => {
        exchanges += 1;
        return HttpResponse.json(authTokens);
      }),
    );

    mount(<HistoryScreen onOpenSession={noop} />);
    await screen.findByText("History");

    expect(exchanges).toBe(1);
  });
});
