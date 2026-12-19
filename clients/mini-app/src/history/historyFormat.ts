import type { components } from "../api/generated";

type SessionSummary = components["schemas"]["SessionSummaryResponse"];

const MS_PER_MINUTE = 60_000;

/** "Tue 16 Dec", in the device's locale. */
export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

/** "November 2026": the group a session belongs to, by its local start date. */
export function monthOf(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

/** "72 min · 6 sets", or just the sets for a session that never finished. */
export function describeSession(session: SessionSummary): string {
  const sets = `${session.workingSetCount} set${session.workingSetCount === 1 ? "" : "s"}`;
  if (session.completedAt === null) return sets;
  const minutes = Math.round((Date.parse(session.completedAt) - Date.parse(session.startedAt)) / MS_PER_MINUTE);
  return `${minutes} min · ${sets}`;
}

/** Sessions split into consecutive month groups, keeping the API's order within and across them. */
export function groupByMonth(sessions: SessionSummary[]): { month: string; sessions: SessionSummary[] }[] {
  const groups: { month: string; sessions: SessionSummary[] }[] = [];
  for (const session of sessions) {
    const month = monthOf(session.startedAt);
    const last = groups.at(-1);
    if (last !== undefined && last.month === month) last.sessions.push(session);
    else groups.push({ month, sessions: [session] });
  }
  return groups;
}
