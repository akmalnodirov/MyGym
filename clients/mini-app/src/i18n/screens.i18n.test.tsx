import { beforeEach, describe, expect, test } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../test/msw/server";
import { IDS, openSession, profile } from "../../test/msw/fixtures";
import { App } from "../App";
import { clearTokens } from "../auth/tokenStore";
import { createFakeRuntime } from "../telegram/fake-runtime";
import { messageFor } from "../errors/codes";
import { shortWeekday } from "./dates";
import { STORAGE_KEY } from "./languageStore";
import { en } from "./en";
import { ru } from "./ru";
import { uz } from "./uz";

// UI words that must never appear on an Uzbek screen. The fixtures' own program and exercise names
// ("Push day", "Bench press") are the user's data and stay as typed, so they are not on this list.
const ENGLISH_UI = [
  "Today", "History", "Profile", "Start workout", "Finish workout", "Save", "This week",
  "Your workouts", "Warm-up", "Working", "Weight unit", "Time zone", "Resume", "Loading",
  "Try again", "Done for today", "View workout", "Rest day", "workouts", "Kilograms",
];
const RAW_KEY = /^[a-z]+(\.[a-zA-Z]+)+$/;
const FIXTURE_DAY_LABEL = "Push day";

function serverSpeaks(language: "Uzbek" | "Russian" | "English") {
  server.use(http.get("/api/me", () => HttpResponse.json({ ...profile, appLanguage: language })));
}

beforeEach(() => clearTokens());

// Waits for text that only a loaded screen shows, then for every spinner and skeleton to go.
async function renderSettled(path: string, readyText: string) {
  const view = render(<App runtime={createFakeRuntime({ initData: "signed" })} initialEntries={[path]} />);
  await screen.findAllByText(readyText);
  await waitFor(() => {
    expect(document.querySelector(".spinner, .skeleton")).toBeNull();
  });
  return view;
}

function visibleText(): string[] {
  const texts: string[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node.textContent?.trim();
    if (text) texts.push(text);
  }
  document.querySelectorAll("[aria-label]").forEach((el) => texts.push(el.getAttribute("aria-label") ?? ""));
  return texts;
}

describe("no screen shows a raw key or an English word in Uzbek", () => {
  beforeEach(() => {
    localStorage.setItem(STORAGE_KEY, "uz");
    serverSpeaks("Uzbek");
  });

  // The pushed screens have no tab bar, so they wait for the fixture's day label instead.
  // The mock serves a workout only once one is open.
  const nothing = () => undefined;
  test.each([
    ["Today", "/", uz.tabs.today, nothing],
    ["History", "/history", uz.tabs.today, nothing],
    ["Profile", "/profile", uz.profile.weightUnit, nothing],
    ["the day preview", `/programs/${IDS.programId}/days/${IDS.dayId}`, FIXTURE_DAY_LABEL, nothing],
    ["a workout", `/sessions/${IDS.sessionId}`, FIXTURE_DAY_LABEL, () => void openSession()],
  ])("%s", async (_name, path, readyText, prepare) => {
    prepare();
    await renderSettled(path, readyText);

    const texts = visibleText();
    for (const text of texts) {
      expect(text, `raw key on ${path}`).not.toMatch(RAW_KEY);
    }
    const joined = ` ${texts.join(" | ")} `;
    for (const word of ENGLISH_UI) {
      expect(joined, `"${word}" on ${path}`).not.toMatch(new RegExp(`(^|[^A-Za-z])${word}([^A-Za-z]|$)`));
    }
  });
});

describe("Russian", () => {
  test("Today in Russian: tab labels, the week line, weekday abbreviations", async () => {
    localStorage.setItem(STORAGE_KEY, "ru");
    serverSpeaks("Russian");

    await renderSettled("/", ru.tabs.today);

    expect(screen.getAllByText(ru.tabs.history).length).toBeGreaterThan(0);
    expect(screen.getByText(ru.today.weekProgress(0, 1))).toBeInTheDocument();
  });

  test("the week line uses Russian plurals for 1 and for 3", () => {
    expect(ru.today.weekProgress(0, 1)).not.toBe(ru.today.weekProgress(0, 3).replace("3", "1"));
    expect(ru.today.weekProgress(0, 1)).toContain("1");
    expect(ru.today.weekProgress(0, 3)).toContain("3");
  });

  test("error messages are translated", () => {
    expect(messageFor("session.already_in_progress", ru)).not.toBe(
      messageFor("session.already_in_progress", en),
    );
    expect(messageFor("no.such_code", ru)).toBe(ru.common.somethingWentWrong);
  });
});

describe("weekday abbreviations follow the language", () => {
  // Expected values come from the same Intl call, because ICU data varies between machines.
  const monday = new Date(Date.UTC(2026, 11, 14, 12));
  const expectedFor = (locale: string) =>
    new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(monday);

  test.each(["uz", "ru", "en"] as const)("%s", (locale) => {
    expect(shortWeekday("Monday", locale)).toBe(expectedFor(locale));
  });

  test("English is Mon, and the other two are not", () => {
    expect(shortWeekday("Monday", "en")).toBe("Mon");
    expect(shortWeekday("Monday", "ru")).not.toBe("Mon");
    expect(shortWeekday("Monday", "uz")).not.toBe("Mon");
  });
});
