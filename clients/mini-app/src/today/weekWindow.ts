const DAYS_PER_WEEK = 7;

/**
 * The current training week: local Monday 00:00 up to, not including, the next local Monday.
 *
 * Device-local, because "this week" is the athlete's week, wherever their phone says they are.
 */
export function weekWindow(now: Date): { start: Date; end: Date } {
  // getDay() puts Sunday at 0; shifting it to 6 makes Monday the first day.
  const daysSinceMonday = (now.getDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysSinceMonday);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + DAYS_PER_WEEK);
  return { start, end };
}
