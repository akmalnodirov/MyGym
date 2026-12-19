import { describe, expect, test } from "vitest";
import type { components } from "../api/generated";
import { weekWindow } from "./weekWindow";
import { weekProgress } from "./weekProgress";
import { orderWeek } from "./orderWeek";
import { chooseHero } from "./chooseHero";

type ProgramDay = components["schemas"]["ProgramDayResponse"];
type DayOfWeek = components["schemas"]["DayOfWeek"];
type Program = components["schemas"]["ProgramResponse"];
type Session = components["schemas"]["SessionResponse"];
type SessionSummary = components["schemas"]["SessionSummaryResponse"];

// All dates are local-time constructors, so these pass in any time zone. December 2026 has
// Mon 14, Wed 16, Fri 18, Sun 20 and Mon 21.
const WED_16 = new Date(2026, 11, 16, 10, 0);

function day(id: string, dayOfWeek: DayOfWeek, order: number): ProgramDay {
  return { id, order, label: id, dayOfWeek, prescriptions: [] };
}

function summary(
  id: string,
  status: SessionSummary["status"],
  startedAt: Date,
  completedAt: Date | null = null,
): SessionSummary {
  return {
    id,
    status,
    startedAt: startedAt.toISOString(),
    completedAt: completedAt === null ? null : completedAt.toISOString(),
    workingSetCount: 6,
  };
}

function program(days: ProgramDay[]): Program {
  return {
    id: "p",
    name: "Program",
    status: "Active",
    visibility: "Private",
    revisionNumber: 1,
    forkedFromProgramId: null,
    days,
  };
}

const openSession: Session = {
  id: "open",
  status: "InProgress",
  startedAt: WED_16.toISOString(),
  completedAt: null,
  programId: "p",
  programRevision: 1,
  programDayId: "wed",
  bodyweightAtSession: null,
  workingSetCount: 3,
  exercises: [],
};

const MON = day("mon", "Monday", 0);
const WED = day("wed", "Wednesday", 1);
const FRI = day("fri", "Friday", 2);
const MON_WED_FRI = [MON, WED, FRI];

describe("weekWindow", () => {
  test("runs from local Monday midnight to the next Monday midnight", () => {
    expect(weekWindow(WED_16)).toEqual({
      start: new Date(2026, 11, 14, 0, 0, 0, 0),
      end: new Date(2026, 11, 21, 0, 0, 0, 0),
    });
  });

  test("Sunday night still belongs to the week that started on Monday", () => {
    expect(weekWindow(new Date(2026, 11, 20, 23, 59))).toEqual(weekWindow(WED_16));
  });

  test("Monday midnight starts the next week", () => {
    expect(weekWindow(new Date(2026, 11, 21, 0, 0)).start).toEqual(new Date(2026, 11, 21));
  });
});

describe("weekProgress", () => {
  test("counts completed sessions started this week, out of the scheduled days", () => {
    const sessions = [
      summary("a", "Completed", new Date(2026, 11, 14, 9), new Date(2026, 11, 14, 10)),
      summary("b", "Completed", new Date(2026, 11, 16, 9), new Date(2026, 11, 16, 10)),
      summary("c", "Abandoned", new Date(2026, 11, 15, 9)),
      summary("d", "Completed", new Date(2026, 11, 13, 23, 30), new Date(2026, 11, 14, 0, 30)),
    ];

    expect(weekProgress(sessions, MON_WED_FRI, WED_16)).toEqual({ done: 2, planned: 3 });
  });

  test("a session started late on Sunday counts in the week it started", () => {
    const lateSunday = summary("s", "Completed", new Date(2026, 11, 20, 23, 30), new Date(2026, 11, 21, 0, 40));

    expect(weekProgress([lateSunday], MON_WED_FRI, new Date(2026, 11, 20, 23, 50)).done).toBe(1);
    expect(weekProgress([lateSunday], MON_WED_FRI, new Date(2026, 11, 21, 8, 0)).done).toBe(0);
  });

  test("a program without weekdays has no planned count", () => {
    expect(weekProgress([], [day("x", null, 0), day("y", null, 1)], WED_16)).toEqual({ done: 0, planned: null });
  });
});

describe("orderWeek", () => {
  test("lists scheduled days Monday to Sunday, then unscheduled days in program order", () => {
    const fri = day("fri", "Friday", 0);
    const loose = day("loose", null, 1);
    const mon = day("mon", "Monday", 2);

    expect(orderWeek([fri, loose, mon]).map((d) => d.id)).toEqual(["mon", "fri", "loose"]);
  });

  test("Sunday comes last among the scheduled days, not first", () => {
    const sun = day("sun", "Sunday", 0);
    const mon = day("mon", "Monday", 1);

    expect(orderWeek([sun, mon]).map((d) => d.id)).toEqual(["mon", "sun"]);
  });
});

describe("chooseHero", () => {
  const base = { current: null, program: program(MON_WED_FRI), weekSessions: [], now: WED_16 };

  test("an open session is offered for resuming", () => {
    expect(chooseHero({ ...base, current: openSession })).toEqual({ kind: "resume", session: openSession });
  });

  test("an open session beats one finished today", () => {
    const finished = summary("f", "Completed", new Date(2026, 11, 16, 7), new Date(2026, 11, 16, 8));

    expect(chooseHero({ ...base, current: openSession, weekSessions: [finished] }).kind).toBe("resume");
  });

  test("a workout completed today is done for today, naming the next scheduled day", () => {
    const finished = summary("f", "Completed", new Date(2026, 11, 16, 7), new Date(2026, 11, 16, 8));

    expect(chooseHero({ ...base, weekSessions: [finished] })).toEqual({
      kind: "doneToday",
      session: finished,
      next: FRI,
    });
  });

  test("a workout completed yesterday does not count as done today", () => {
    const yesterday = summary("y", "Completed", new Date(2026, 11, 15, 7), new Date(2026, 11, 15, 8));

    expect(chooseHero({ ...base, weekSessions: [yesterday] })).toEqual({ kind: "today", day: WED });
  });

  test("an abandoned workout today is not done, so today's day is offered", () => {
    const abandoned = summary("a", "Abandoned", new Date(2026, 11, 16, 7));

    expect(chooseHero({ ...base, weekSessions: [abandoned] })).toEqual({ kind: "today", day: WED });
  });

  test("done today keys on the completion date, for a session started before midnight", () => {
    const pastMidnight = summary("m", "Completed", new Date(2026, 11, 15, 23, 30), new Date(2026, 11, 16, 0, 40));

    expect(chooseHero({ ...base, weekSessions: [pastMidnight] }).kind).toBe("doneToday");
  });

  test("the day scheduled today is offered", () => {
    expect(chooseHero(base)).toEqual({ kind: "today", day: WED });
  });

  test("a day without a workout is a rest day naming the next one", () => {
    expect(chooseHero({ ...base, now: new Date(2026, 11, 15, 10) })).toEqual({ kind: "restDay", next: WED });
  });

  test("the next day wraps from Friday round to Monday", () => {
    expect(chooseHero({ ...base, now: new Date(2026, 11, 19, 10) })).toEqual({ kind: "restDay", next: MON });

    const finishedFriday = summary("f", "Completed", new Date(2026, 11, 18, 7), new Date(2026, 11, 18, 8));
    expect(chooseHero({ ...base, weekSessions: [finishedFriday], now: new Date(2026, 11, 18, 12) })).toEqual({
      kind: "doneToday",
      session: finishedFriday,
      next: MON,
    });
  });

  test("a program without weekdays has no hero", () => {
    expect(chooseHero({ ...base, program: program([day("x", null, 0)]) })).toEqual({ kind: "unscheduled" });
  });

  test("done today without weekdays has no next day", () => {
    const finished = summary("f", "Completed", new Date(2026, 11, 16, 7), new Date(2026, 11, 16, 8));

    expect(chooseHero({ ...base, program: program([day("x", null, 0)]), weekSessions: [finished] })).toEqual({
      kind: "doneToday",
      session: finished,
      next: null,
    });
  });

  test("no active program", () => {
    expect(chooseHero({ ...base, program: null })).toEqual({ kind: "noProgram" });
  });
});
