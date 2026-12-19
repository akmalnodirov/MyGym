import type { components } from "../api/generated";
import { weekdayIndexOf } from "./todaysDay";

type ProgramDay = components["schemas"]["ProgramDayResponse"];

const DAYS_PER_WEEK = 7;

/** Position in a Monday-first week, or null for a day without a weekday. */
function mondayFirstIndex(day: ProgramDay): number | null {
  const index = weekdayIndexOf(day.dayOfWeek);
  return index === null ? null : (index + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
}

/** The week as the athlete reads it: Monday to Sunday, then the days with no weekday in program order. */
export function orderWeek(days: ProgramDay[]): ProgramDay[] {
  return [...days].sort((a, b) => {
    const left = mondayFirstIndex(a);
    const right = mondayFirstIndex(b);
    if (left === null && right === null) return a.order - b.order;
    if (left === null) return 1;
    if (right === null) return -1;
    return left - right || a.order - b.order;
  });
}
