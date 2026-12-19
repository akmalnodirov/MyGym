import type { components } from "../api/generated";
import { pickTodaysDay, weekdayIndexOf } from "./todaysDay";

type ProgramDay = components["schemas"]["ProgramDayResponse"];
type Program = components["schemas"]["ProgramResponse"];
type Session = components["schemas"]["SessionResponse"];
type SessionSummary = components["schemas"]["SessionSummaryResponse"];

export type Hero =
  | { kind: "resume"; session: Session }
  | { kind: "doneToday"; session: SessionSummary; next: ProgramDay | null }
  | { kind: "today"; day: ProgramDay }
  | { kind: "restDay"; next: ProgramDay }
  | { kind: "unscheduled" }
  | { kind: "noProgram" };

const DAYS_PER_WEEK = 7;

function isSameLocalDate(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** The latest workout completed on `now`'s local date, by its completion time. */
function completedToday(sessions: SessionSummary[], now: Date): SessionSummary | null {
  let latest: SessionSummary | null = null;
  for (const session of sessions) {
    if (session.status !== "Completed" || session.completedAt === null) continue;
    if (!isSameLocalDate(new Date(session.completedAt), now)) continue;
    if (latest === null || (latest.completedAt ?? "") < session.completedAt) latest = session;
  }
  return latest;
}

/** The first scheduled day after today's weekday, wrapping round the week; null when none is scheduled. */
function nextScheduledDay(days: ProgramDay[], weekday: number): ProgramDay | null {
  const ordered = [...days].sort((a, b) => a.order - b.order);
  for (let ahead = 1; ahead <= DAYS_PER_WEEK; ahead += 1) {
    const target = (weekday + ahead) % DAYS_PER_WEEK;
    const match = ordered.find((day) => weekdayIndexOf(day.dayOfWeek) === target);
    if (match !== undefined) return match;
  }
  return null;
}

/**
 * Decides what leads the Today screen (spec 2026-12-17 §6.1), in the spec's order: an open
 * session, a workout already finished today, today's scheduled day, a rest day, a program without
 * weekdays, and no program at all.
 */
export function chooseHero(input: {
  current: Session | null;
  program: Program | null;
  weekSessions: SessionSummary[];
  now: Date;
}): Hero {
  const { current, program, weekSessions, now } = input;
  const days = program?.days ?? [];
  const weekday = now.getDay();

  if (current !== null) return { kind: "resume", session: current };

  const finished = completedToday(weekSessions, now);
  if (finished !== null) return { kind: "doneToday", session: finished, next: nextScheduledDay(days, weekday) };

  if (program === null) return { kind: "noProgram" };

  const today = pickTodaysDay(days, weekday).today;
  if (today !== null) return { kind: "today", day: today };

  const next = nextScheduledDay(days, weekday);
  return next === null ? { kind: "unscheduled" } : { kind: "restDay", next };
}
