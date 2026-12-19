import type { components } from "../api/generated";
import { weekWindow } from "./weekWindow";

type ProgramDay = components["schemas"]["ProgramDayResponse"];
type SessionSummary = components["schemas"]["SessionSummaryResponse"];

/**
 * Workouts completed this week against the number the program schedules.
 *
 * A session counts in the week it started, so a Sunday-night workout that runs past midnight is
 * still last week's. Abandoned sessions do not count. `planned` is null when no day has a weekday:
 * there is no target to measure against.
 */
export function weekProgress(
  sessions: SessionSummary[],
  days: ProgramDay[],
  now: Date,
): { done: number; planned: number | null } {
  const { start, end } = weekWindow(now);
  const done = sessions.filter((session) => {
    if (session.status !== "Completed") return false;
    const startedAt = new Date(session.startedAt);
    return startedAt >= start && startedAt < end;
  }).length;

  const planned = days.filter((day) => day.dayOfWeek !== null).length;
  return { done, planned: planned === 0 ? null : planned };
}
