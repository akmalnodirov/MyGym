import { http, HttpResponse, type HttpHandler } from "msw";
import type { components } from "../../src/api/generated";
import * as fx from "./fixtures";
import { mockProfile } from "./handlers";

type DayOfWeek = Exclude<components["schemas"]["DayOfWeek"], null>;
type ProgramDay = components["schemas"]["ProgramDayResponse"];

/**
 * Development-only overrides, chosen with `?scenario=` in the URL, so every state of the
 * redesigned screens can be opened (and screenshotted) in an ordinary browser. Listed in the
 * README. Tests never use these: they set their own handlers per case.
 */
export const SCENARIOS = [
  "resume",
  "done-today",
  "today",
  "rest-day",
  "unscheduled",
  "no-program",
  "live-session",
  "long-names",
  "error",
] as const;

const WEEKDAYS: DayOfWeek[] = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MS_PER_MINUTE = 60_000;

/** The fixture program, with three more days around the Push day the fixtures describe. */
function weekProgram(pushDayOn: DayOfWeek | null, others: (DayOfWeek | null)[]): components["schemas"]["ProgramResponse"] {
  const [push] = fx.program.days;
  if (push === undefined) throw new Error("The fixture program has no days.");
  const labels = ["Lower body", "Full body", "Mobility"];
  const extra: ProgramDay[] = labels.map((label, index) => ({
    ...push,
    id: `00000000-0000-4000-8000-0000000001${index}0`,
    order: index + 1,
    label,
    dayOfWeek: others[index] ?? null,
  }));
  return { ...fx.program, days: [{ ...push, dayOfWeek: pushDayOn }, ...extra] };
}

function programIs(program: components["schemas"]["ProgramResponse"]): HttpHandler {
  return http.get("/api/programs/:id", () => HttpResponse.json(program));
}

/** Weekdays counted from today, so a scenario looks the same whichever day it is opened. */
function weekdayFromToday(offset: number): DayOfWeek {
  return WEEKDAYS[(new Date().getDay() + offset + 7) % 7] ?? "Monday";
}

function finishedToday(): components["schemas"]["SessionSummaryResponse"] {
  const now = Date.now();
  return {
    id: fx.IDS.completedSessionId,
    status: "Completed",
    startedAt: new Date(now - 62 * MS_PER_MINUTE).toISOString(),
    completedAt: new Date(now - 5 * MS_PER_MINUTE).toISOString(),
    workingSetCount: 18,
  };
}

/** The fixture session, but started 23 minutes ago, so the elapsed clock reads like a real workout. */
function openRecentSession(): void {
  const session = fx.openSession();
  session.startedAt = new Date(Date.now() - 23 * MS_PER_MINUTE).toISOString();
}

export function scenarioHandlers(scenario: string | null): HttpHandler[] {
  const today = weekdayFromToday(0);
  const scheduledWeek = weekProgram(today, [weekdayFromToday(2), weekdayFromToday(4), null]);

  switch (scenario) {
    case "resume":
      openRecentSession();
      return [programIs(scheduledWeek)];
    case "done-today":
      return [
        programIs(scheduledWeek),
        http.get("/api/sessions", () => HttpResponse.json([finishedToday(), ...fx.sessionSummaries])),
      ];
    case "today":
      return [programIs(scheduledWeek)];
    case "rest-day":
      return [programIs(weekProgram(weekdayFromToday(1), [weekdayFromToday(3), weekdayFromToday(5), null]))];
    case "unscheduled":
      return [programIs(weekProgram(null, [null, null, null]))];
    case "no-program":
      return [http.get("/api/programs", () => HttpResponse.json([]))];
    case "live-session":
      openRecentSession();
      fx.logSet(fx.IDS.benchSessionExerciseId, {
        clientSetId: "00000000-0000-4000-8000-00000000c001",
        kind: "Working",
        weight: 80,
        reps: 8,
        rir: 2,
      });
      return [programIs(scheduledWeek)];
    case "long-names":
      openRecentSession();
      return [
        programIs(scheduledWeek),
        http.get("/api/me", () => HttpResponse.json({ ...mockProfile(), preferredUnit: "Pounds", loadingIncrement: 5 })),
        http.get("/api/exercises", () =>
          HttpResponse.json(
            fx.exercises.map((exercise, index) => ({
              ...exercise,
              name: index === 0 ? "Romanian deadlift with a pause below the knee" : "Single-arm cable lateral raise",
            })),
          ),
        ),
        http.get("/api/sessions/:id", () => {
          const session = fx.currentSession();
          if (session === null) return new HttpResponse(null, { status: 404 });
          return HttpResponse.json({
            ...session,
            exercises: session.exercises.map((exercise, index) =>
              index === 0 ? { ...exercise, suggestedWorkingWeight: 1000, targetRepMin: 10, targetRepMax: 12 } : exercise,
            ),
          });
        }),
      ];
    case "error":
      return [
        http.get("/api/programs", () =>
          HttpResponse.json({ title: "Server error", status: 500 }, { status: 500 }),
        ),
      ];
    default:
      return [];
  }
}
