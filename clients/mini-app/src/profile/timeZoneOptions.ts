import { TIME_ZONES } from "./timezones";

// The typographic minus, as in "UTC−03:30": a hyphen reads as a dash next to the digits.
const MINUS = "−";
const MINUTES_PER_HOUR = 60;
const MS_PER_MINUTE = 60_000;
const MS_PER_SECOND = 1_000;
const LONG_OFFSET = /^GMT(?:([+\-−])(\d{2}):?(\d{2}))?$/;
const OFFSET_LABEL = /^UTC([+−])(\d{2}):(\d{2})$/;

/**
 * Every zone to offer, sorted and without duplicates: the WebView's own list where it has one
 * (Chrome 99, Safari 15.4), else the bundled list. The saved zone is always in it, even when the
 * list lacks it (UTC, or a legacy alias such as Asia/Calcutta), so it can be shown as current.
 */
export function listTimeZones(current: string): string[] {
  const source = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : TIME_ZONES;
  return [...new Set([...source, current])].sort();
}

/**
 * The zone's offset at `at`: "UTC+05:00", "UTC−03:30", "UTC+00:00". Empty for a zone this WebView
 * does not know, which the saved value can be; a missing offset beats a broken page.
 */
export function formatOffset(zone: string, at: Date): string {
  try {
    return labelFor(longOffsetMinutes(zone, at) ?? partsOffsetMinutes(zone, at));
  } catch (error) {
    if (error instanceof RangeError) return "";
    throw error;
  }
}

/** "America/St_Johns" as people read it: "America/St Johns". IANA ids stay ids in every language. */
export function zoneLabel(zone: string): string {
  return zone.replaceAll("_", " ");
}

/** Case-insensitive; "/" and "_" count as spaces; "+5" and "+05" both find a UTC+05:00 zone. */
export function matchesZone(zone: string, offsetLabel: string, query: string): boolean {
  const needle = normalize(query);
  if (needle === "") return true;
  return normalize(`${zone} ${offsetLabel} ${compactOffset(offsetLabel)}`).includes(needle);
}

/**
 * The phone's own zone, to offer first: when it differs from the saved one, or when the saved one
 * is UTC, the server's default for a profile whose zone was never chosen.
 */
export function suggestedZone(saved: string): string | null {
  const phone: string | undefined = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (phone === undefined || phone === "") return null;
  return phone !== saved || saved === "UTC" ? phone : null;
}

// Null when this WebView has no "longOffset" (Chrome before 95), so the caller computes it instead.
function longOffsetMinutes(zone: string, at: Date): number | null {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" });
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
  const name = format.formatToParts(at).find((part) => part.type === "timeZoneName")?.value ?? "";
  const match = LONG_OFFSET.exec(name);
  if (match === null) return null;
  const [, sign, hours, minutes] = match;
  if (sign === undefined) return 0;
  const magnitude = Number(hours ?? "0") * MINUTES_PER_HOUR + Number(minutes ?? "0");
  return sign === "+" ? magnitude : -magnitude;
}

// The wall-clock time in the zone, read back as if it were UTC, minus the instant itself.
function partsOffsetMinutes(zone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const value = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  const wallClockAsUtc = Date.UTC(
    value("year"),
    value("month") - 1,
    value("day"),
    value("hour"),
    value("minute"),
    value("second"),
  );
  const instant = Math.floor(at.getTime() / MS_PER_SECOND) * MS_PER_SECOND;
  return Math.round((wallClockAsUtc - instant) / MS_PER_MINUTE);
}

function labelFor(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? MINUS : "+";
  const magnitude = Math.abs(offsetMinutes);
  const hours = String(Math.floor(magnitude / MINUTES_PER_HOUR)).padStart(2, "0");
  const minutes = String(magnitude % MINUTES_PER_HOUR).padStart(2, "0");
  return `UTC${sign}${hours}:${minutes}`;
}

// "UTC+05:00" → "UTC+5", "UTC−03:30" → "UTC−3:30": how people type an offset.
function compactOffset(label: string): string {
  const match = OFFSET_LABEL.exec(label);
  if (match === null) return "";
  const [, sign, hours, minutes] = match;
  return `UTC${sign ?? ""}${Number(hours ?? "0")}${minutes === "00" ? "" : `:${minutes ?? ""}`}`;
}

function normalize(text: string): string {
  return text.toLowerCase().replaceAll(MINUS, "-").replace(/[/_\s]+/g, " ").trim();
}
