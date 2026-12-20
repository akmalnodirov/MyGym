import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "../../test/msw/server";
import { profile } from "../../test/msw/fixtures";
import { App } from "../App";
import { clearTokens } from "../auth/tokenStore";
import { en } from "../i18n/en";
import { createFakeRuntime, type FakeTelegramRuntime } from "../telegram/fake-runtime";
import { TIME_ZONES } from "./timezones";
import { formatOffset, listTimeZones, matchesZone, suggestedZone } from "./timeZoneOptions";

const RealDateTimeFormat = Intl.DateTimeFormat;
const phoneZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
// Mid-January: no daylight saving anywhere in the northern hemisphere zones used below.
const WINTER = new Date(Date.UTC(2026, 0, 15, 12));

/** A WebView whose Intl lacks some features; everything else is the real Intl. */
function stubIntl(overrides: Partial<Record<"supportedValuesOf" | "DateTimeFormat", unknown>>) {
  vi.stubGlobal("Intl", Object.assign(Object.create(Intl) as typeof Intl, overrides));
}

// An Intl.DateTimeFormat that rejects timeZoneName "longOffset", as Chrome before 95 does.
function DateTimeFormatWithoutLongOffset(
  locales?: string | string[],
  options?: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  if (options?.timeZoneName === "longOffset") throw new RangeError("Invalid timeZoneName");
  return new RealDateTimeFormat(locales, options);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the zone list", () => {
  test('"tashkent" and "asia tash" find Asia/Tashkent; "+05" and "+5" find it too', () => {
    for (const query of ["tashkent", "asia tash", "ASIA/TASH", "+05", "+5", "utc+5"]) {
      expect(matchesZone("Asia/Tashkent", "UTC+05:00", query), query).toBe(true);
    }
    expect(matchesZone("Asia/Tashkent", "UTC+05:00", "berlin")).toBe(false);
    expect(matchesZone("America/St_Johns", "UTC−03:30", "st johns")).toBe(true);
    expect(matchesZone("America/St_Johns", "UTC−03:30", "-3:30")).toBe(true);
  });

  test("a saved zone missing from the list is still listed (Review Focus 3)", () => {
    stubIntl({ supportedValuesOf: () => ["Europe/Berlin", "Asia/Tashkent", "Asia/Tashkent"] });

    expect(listTimeZones("Asia/Calcutta")).toEqual(["Asia/Calcutta", "Asia/Tashkent", "Europe/Berlin"]);
    expect(listTimeZones("UTC")).toContain("UTC");
  });

  test("without Intl.supportedValuesOf the bundled list is used (Review Focus 4)", () => {
    stubIntl({ supportedValuesOf: undefined });

    const zones = listTimeZones("Asia/Tashkent");
    expect(zones).toEqual([...new Set(TIME_ZONES)].sort());
    expect(zones.length).toBeGreaterThan(400);
  });
});

describe("formatOffset", () => {
  const expectations: [string, string][] = [
    ["Asia/Tashkent", "UTC+05:00"],
    ["UTC", "UTC+00:00"],
    ["America/St_Johns", "UTC−03:30"],
    ["Asia/Kathmandu", "UTC+05:45"],
  ];

  test("gives UTC+05:00 for Tashkent and UTC+00:00 for UTC, with longOffset", () => {
    for (const [zone, label] of expectations) expect(formatOffset(zone, WINTER), zone).toBe(label);
  });

  test("gives the same without longOffset (Review Focus 4)", () => {
    stubIntl({ DateTimeFormat: DateTimeFormatWithoutLongOffset });
    for (const [zone, label] of expectations) expect(formatOffset(zone, WINTER), zone).toBe(label);
  });

  test("gives nothing, rather than throwing, for a zone this WebView does not know", () => {
    expect(formatOffset("Mars/Olympus_Mons", WINTER)).toBe("");
  });
});

describe("suggestedZone", () => {
  test("suggests the phone's zone when the saved one is UTC or another zone", () => {
    expect(suggestedZone("UTC")).toBe(phoneZone);
    const elsewhere = phoneZone === "Europe/Berlin" ? "Asia/Tokyo" : "Europe/Berlin";
    expect(suggestedZone(elsewhere)).toBe(phoneZone);
  });

  test("suggests nothing when the phone is already in the saved zone", () => {
    if (phoneZone === "UTC") return;
    expect(suggestedZone(phoneZone)).toBeNull();
  });
});

describe("the Timezone page", () => {
  let runtime: FakeTelegramRuntime;
  let patches: { timeZoneId?: string }[];

  beforeEach(() => {
    clearTokens();
    runtime = createFakeRuntime({ initData: "signed" });
    patches = [];
  });

  function serverHasZone(timeZoneId: string) {
    let saved = { ...profile, timeZoneId };
    server.use(
      http.get("/api/me", () => HttpResponse.json(saved)),
      http.patch("/api/me", async ({ request }) => {
        const body = (await request.json()) as typeof saved;
        patches.push(body);
        if (body.timeZoneId === "Mars/Olympus_Mons") {
          return HttpResponse.json(
            { title: "unknown zone", status: 422, errorCode: "profile.time_zone_unknown" },
            { status: 422 },
          );
        }
        saved = { ...saved, ...body };
        return HttpResponse.json(saved);
      }),
    );
  }

  function group(header: string): HTMLElement {
    const section = screen.getByRole("heading", { name: header }).closest("section");
    if (section === null) throw new Error(`No group headed "${header}".`);
    return section;
  }

  test("picking a zone puts it in the draft, goes back, and Save sends it", async () => {
    serverHasZone("UTC");
    render(<App runtime={runtime} initialEntries={["/profile"]} />);

    await userEvent.click(await screen.findByRole("button", { name: new RegExp(en.profile.timeZone) }));
    await userEvent.type(await screen.findByRole("searchbox"), "tashkent");
    await userEvent.click(within(group(en.timezone.all)).getByRole("button", { name: /Asia\/Tashkent/ }));

    expect(await screen.findByRole("heading", { name: en.profile.title })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Asia\/Tashkent/ })).toBeInTheDocument();
    // Nothing is saved by picking: the zone waits in the draft for Save, like every other field.
    expect(patches).toEqual([]);
    expect(runtime.mainButton.visible).toBe(true);

    runtime.mainButton.click();
    await waitFor(() => expect(patches.at(-1)?.timeZoneId).toBe("Asia/Tashkent"));
  });

  test("a saved zone missing from the list is listed, checked, and Save keeps it (Review Focus 3)", async () => {
    stubIntl({ supportedValuesOf: () => ["Asia/Tashkent", "Europe/Berlin"] });
    serverHasZone("Asia/Calcutta");
    render(<App runtime={runtime} initialEntries={["/profile", "/profile/timezone"]} />);

    await screen.findByRole("heading", { name: en.timezone.all });
    const saved = within(group(en.timezone.all)).getByRole("button", { name: /Asia\/Calcutta/ });
    expect(saved).toHaveAttribute("aria-current", "true");

    runtime.backButton.click();
    const bodyweight = await screen.findByDisplayValue("74");
    await userEvent.clear(bodyweight);
    await userEvent.type(bodyweight, "76.5");
    runtime.mainButton.click();
    await waitFor(() => expect(patches.at(-1)?.timeZoneId).toBe("Asia/Calcutta"));
  });

  test("the phone's zone is suggested when the saved one is UTC", async () => {
    serverHasZone("UTC");
    render(<App runtime={runtime} initialEntries={["/profile", "/profile/timezone"]} />);

    await screen.findByRole("heading", { name: en.timezone.suggested });
    const label = phoneZone.replaceAll("_", " ");
    expect(within(group(en.timezone.suggested)).getByRole("button", { name: new RegExp(label) })).toBeInTheDocument();
  });

  test("a zone the server rejects is explained on Profile", async () => {
    stubIntl({ supportedValuesOf: () => ["Asia/Tashkent", "Mars/Olympus_Mons"] });
    serverHasZone("Asia/Tashkent");
    render(<App runtime={runtime} initialEntries={["/profile", "/profile/timezone"]} />);

    await screen.findByRole("heading", { name: en.timezone.all });
    await userEvent.click(within(group(en.timezone.all)).getByRole("button", { name: /Mars\/Olympus Mons/ }));
    await screen.findByRole("heading", { name: en.profile.title });
    runtime.mainButton.click();

    expect(await screen.findByText(en.errors["profile.time_zone_unknown"])).toBeInTheDocument();
  });
});
