import type { components } from "../api/generated";
import type { Locale } from "./languages";

type DayOfWeek = NonNullable<components["schemas"]["DayOfWeek"]>;

// A known Monday (2026-12-14) as UTC noon: formatting it in UTC gives each weekday's name without
// the device's timezone ever shifting the date.
const MONDAY_UTC = Date.UTC(2026, 11, 14, 12);
const MS_PER_DAY = 86_400_000;
const OFFSET_FROM_MONDAY: Record<DayOfWeek, number> = {
  Monday: 0, Tuesday: 1, Wednesday: 2, Thursday: 3, Friday: 4, Saturday: 5, Sunday: 6,
};

function weekdayName(day: DayOfWeek, locale: Locale, width: "short" | "long"): string {
  const date = new Date(MONDAY_UTC + OFFSET_FROM_MONDAY[day] * MS_PER_DAY);
  return new Intl.DateTimeFormat(locale, { weekday: width, timeZone: "UTC" }).format(date);
}

/** "Mon", "Пн", "Du": the week list's weekday column. */
export function shortWeekday(day: DayOfWeek, locale: Locale): string {
  return weekdayName(day, locale, "short");
}

/** "Monday", "понедельник", "dushanba": for "Next: …". */
export function longWeekday(day: DayOfWeek, locale: Locale): string {
  return weekdayName(day, locale, "long");
}

/** Today's header line: "Saturday 20 December", in the app's language. */
export function formatToday(now: Date, locale: Locale): string {
  return now.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
}
