const SECONDS_PER_MINUTE = 60;

function asMinutes(seconds: number): string {
  const minutes = seconds / SECONDS_PER_MINUTE;
  return Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
}

/** "rest 2–3 min", or "rest 2 min" when the range is a single value. */
export function restLabel(minSeconds: number, maxSeconds: number): string {
  return minSeconds === maxSeconds
    ? `rest ${asMinutes(minSeconds)} min`
    : `rest ${asMinutes(minSeconds)}–${asMinutes(maxSeconds)} min`;
}
