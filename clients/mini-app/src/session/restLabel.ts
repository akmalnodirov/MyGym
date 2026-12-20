import type { Messages } from "../i18n/en";

const SECONDS_PER_MINUTE = 60;

function asMinutes(seconds: number): string {
  const minutes = seconds / SECONDS_PER_MINUTE;
  return Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
}

/** "rest 2–3 min", or "rest 2 min" when the range is a single value, in the app's language. */
export function restLabel(minSeconds: number, maxSeconds: number, t: Messages): string {
  return t.session.rest(asMinutes(minSeconds), asMinutes(maxSeconds));
}
