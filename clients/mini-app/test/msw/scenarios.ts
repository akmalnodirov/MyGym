import { http, HttpResponse, type HttpHandler } from "msw";
import type { components } from "../../src/api/generated";
import * as fx from "./fixtures";
import type { PickedPhoto } from "../../src/avatar/loadPhoto";
import { mockProfile } from "./handlers";
import { drawLandscape, drawPortrait, toJpegBytes } from "./samplePhotos";

type DayOfWeek = Exclude<components["schemas"]["DayOfWeek"], null>;
type ProgramDay = components["schemas"]["ProgramDayResponse"];

/**
 * Development-only overrides, chosen with `?scenario=` in the URL, so every state of the
 * redesigned screens can be opened (and screenshotted) in an ordinary browser. Listed in the
 * README. Tests never use these: they set their own handlers per case.
 */
export const SCENARIOS = [
  "resume",
  "done-today",
  "today",
  "rest-day",
  "unscheduled",
  "no-program",
  "live-session",
  "long-names",
  "error",
  "avatar-uploaded",
  "avatar-telegram",
  "avatar-none",
  "crop",
] as const;

const SAMPLE_AVATAR_ID = "0198f6a0-0000-7000-8000-00000000a001";
const SAMPLE_AVATAR_URL = `/api/avatars/${SAMPLE_AVATAR_ID}`;
// A real-looking Telegram photo link; the mock worker answers it, so nothing leaves the machine.
const SAMPLE_TELEGRAM_PHOTO_URL = "https://t.me/i/userpic/320/mygym-sample.jpg";
const SAMPLE_AVATAR_SIDE_PX = 256;
const SAMPLE_LANDSCAPE = { width: 1600, height: 1200 };

function profileWithAvatar(avatar: components["schemas"]["AvatarResponse"] | null): HttpHandler {
  return http.get("/api/me", () => HttpResponse.json({ ...mockProfile(), avatar }));
}

function samplePortrait(): HttpResponse<ArrayBuffer> | Promise<HttpResponse<ArrayBuffer>> {
  return toJpegBytes(drawPortrait(SAMPLE_AVATAR_SIDE_PX)).then(
    (bytes) => new HttpResponse(bytes, { headers: { "content-type": "image/jpeg" } }),
  );
}

/** The photo the `crop` scenario opens the crop screen with; null for every other scenario. */
export async function scenarioPickedPhoto(scenario: string | null): Promise<PickedPhoto | null> {
  if (scenario !== "crop") return null;
  const canvas = drawLandscape(SAMPLE_LANDSCAPE.width, SAMPLE_LANDSCAPE.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (blob === null) throw new Error("Could not encode the sample photo.");
  return { source: canvas, ...SAMPLE_LANDSCAPE, displayUrl: URL.createObjectURL(blob) };
}

const WEEKDAYS: DayOfWeek[] = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MS_PER_MINUTE = 60_000;

/** The fixture program, with three more days around the Push day the fixtures describe. */
function weekProgram(pushDayOn: DayOfWeek | null, others: (DayOfWeek | null)[]): components["schemas"]["ProgramResponse"] {
  const [push] = fx.program.days;
  if (push === undefined) throw new Error("The fixture program has no days.");
  const labels = ["Lower body", "Full body", "Mobility"];
  const extra: ProgramDay[] = labels.map((label, index) => ({
    ...push,
    id: `00000000-0000-4000-8000-0000000001${index}0`,
    order: index + 1,
    label,
    dayOfWeek: others[index] ?? null,
  }));
  return { ...fx.program, days: [{ ...push, dayOfWeek: pushDayOn }, ...extra] };
}

function programIs(program: components["schemas"]["ProgramResponse"]): HttpHandler {
  return http.get("/api/programs/:id", () => HttpResponse.json(program));
}

/** Weekdays counted from today, so a scenario looks the same whichever day it is opened. */
function weekdayFromToday(offset: number): DayOfWeek {
  return WEEKDAYS[(new Date().getDay() + offset + 7) % 7] ?? "Monday";
}

function finishedToday(): components["schemas"]["SessionSummaryResponse"] {
  const now = Date.now();
  return {
    id: fx.IDS.completedSessionId,
    status: "Completed",
    startedAt: new Date(now - 62 * MS_PER_MINUTE).toISOString(),
    completedAt: new Date(now - 5 * MS_PER_MINUTE).toISOString(),
    workingSetCount: 18,
  };
}

/** The fixture session, but started 23 minutes ago, so the elapsed clock reads like a real workout. */
function openRecentSession(): void {
  const session = fx.openSession();
  session.startedAt = new Date(Date.now() - 23 * MS_PER_MINUTE).toISOString();
}

export function scenarioHandlers(scenario: string | null): HttpHandler[] {
  const today = weekdayFromToday(0);
  const scheduledWeek = weekProgram(today, [weekdayFromToday(2), weekdayFromToday(4), null]);

  switch (scenario) {
    case "resume":
      openRecentSession();
      return [programIs(scheduledWeek)];
    case "done-today":
      return [
        programIs(scheduledWeek),
        http.get("/api/sessions", () => HttpResponse.json([finishedToday(), ...fx.sessionSummaries])),
      ];
    case "today":
      return [programIs(scheduledWeek)];
    case "rest-day":
      return [programIs(weekProgram(weekdayFromToday(1), [weekdayFromToday(3), weekdayFromToday(5), null]))];
    case "unscheduled":
      return [programIs(weekProgram(null, [null, null, null]))];
    case "no-program":
      return [http.get("/api/programs", () => HttpResponse.json([]))];
    case "live-session":
      openRecentSession();
      fx.logSet(fx.IDS.benchSessionExerciseId, {
        clientSetId: "00000000-0000-4000-8000-00000000c001",
        kind: "Working",
        weight: 80,
        reps: 8,
        rir: 2,
      });
      return [programIs(scheduledWeek)];
    case "long-names":
      openRecentSession();
      return [
        programIs(scheduledWeek),
        http.get("/api/me", () => HttpResponse.json({ ...mockProfile(), preferredUnit: "Pounds", loadingIncrement: 5 })),
        http.get("/api/exercises", () =>
          HttpResponse.json(
            fx.exercises.map((exercise, index) => ({
              ...exercise,
              name: index === 0 ? "Romanian deadlift with a pause below the knee" : "Single-arm cable lateral raise",
            })),
          ),
        ),
        http.get("/api/sessions/:id", () => {
          const session = fx.currentSession();
          if (session === null) return new HttpResponse(null, { status: 404 });
          return HttpResponse.json({
            ...session,
            exercises: session.exercises.map((exercise, index) =>
              index === 0 ? { ...exercise, suggestedWorkingWeight: 1000, targetRepMin: 10, targetRepMax: 12 } : exercise,
            ),
          });
        }),
      ];
    case "avatar-uploaded":
      return [
        profileWithAvatar({
          source: "Uploaded",
          url: SAMPLE_AVATAR_URL,
          upload: {
            id: SAMPLE_AVATAR_ID,
            url: SAMPLE_AVATAR_URL,
            fileName: "avatar.jpg",
            contentType: "image/jpeg",
            sizeBytes: 24_000,
          },
        }),
        http.get(SAMPLE_AVATAR_URL, samplePortrait),
      ];
    case "avatar-telegram":
      return [
        profileWithAvatar({ source: "Telegram", url: SAMPLE_TELEGRAM_PHOTO_URL, upload: null }),
        http.get(SAMPLE_TELEGRAM_PHOTO_URL, samplePortrait),
      ];
    case "avatar-none":
      return [profileWithAvatar(null)];
    case "error":
      return [
        http.get("/api/programs", () =>
          HttpResponse.json({ title: "Server error", status: 500 }, { status: 500 }),
        ),
      ];
    default:
      return [];
  }
}
