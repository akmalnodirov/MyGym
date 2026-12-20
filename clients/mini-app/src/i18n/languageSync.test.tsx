import { beforeEach, expect, test } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { QueryClientProvider } from "@tanstack/react-query";

import { server } from "../../test/msw/server";
import { profile } from "../../test/msw/fixtures";
import { App } from "../App";
import { createQueryClient } from "../api/queryClient";
import { useExerciseNames } from "../api/queries";
import { AuthProvider } from "../auth/AuthProvider";
import { clearTokens } from "../auth/tokenStore";
import { TelegramProvider } from "../telegram/TelegramProvider";
import { createFakeRuntime } from "../telegram/fake-runtime";
import { I18nProvider, useT } from "./I18nProvider";
import { useChooseLanguage } from "./useLanguageSync";
import { STORAGE_KEY, UNSYNCED_KEY, isUnsynced } from "./languageStore";
import { ru } from "./ru";

const putBodies: unknown[] = [];

beforeEach(() => {
  clearTokens();
  localStorage.clear();
  putBodies.length = 0;
});

function serverSpeaks(language: "Uzbek" | "Russian" | "English", putStatus = 200) {
  let current = language;
  server.use(
    http.get("/api/me", () => HttpResponse.json({ ...profile, appLanguage: current })),
    http.put("/api/me/app-language", async ({ request }) => {
      const body = (await request.json()) as { appLanguage: typeof current };
      putBodies.push(body);
      if (putStatus !== 200) return HttpResponse.json({ title: "boom" }, { status: putStatus });
      current = body.appLanguage;
      return HttpResponse.json({ ...profile, appLanguage: current });
    }),
  );
}

function renderApp() {
  return render(<App runtime={createFakeRuntime({ initData: "signed" })} initialEntries={["/"]} />);
}

let chooser: ReturnType<typeof useChooseLanguage> | null = null;
let currentLocale = "";

function Probe() {
  chooser = useChooseLanguage();
  const { locale } = useT();
  currentLocale = locale;
  useExerciseNames();
  return null;
}

function renderProbe() {
  return render(
    <TelegramProvider runtime={createFakeRuntime({ initData: "signed" })}>
      <I18nProvider>
        <QueryClientProvider client={createQueryClient()}>
          <AuthProvider>
            <Probe />
          </AuthProvider>
        </QueryClientProvider>
      </I18nProvider>
    </TelegramProvider>,
  );
}

test("the server's language replaces the stored one once the profile loads", async () => {
  localStorage.setItem(STORAGE_KEY, "en");
  serverSpeaks("Russian");

  renderApp();

  await waitFor(() => expect(document.documentElement.lang).toBe("ru"));
  expect(localStorage.getItem(STORAGE_KEY)).toBe("ru");
  expect(putBodies).toEqual([]);
});

test("an unsynced choice beats the server and is sent again", async () => {
  localStorage.setItem(STORAGE_KEY, "en");
  localStorage.setItem(UNSYNCED_KEY, "1");
  serverSpeaks("Russian");

  renderApp();

  await waitFor(() => expect(putBodies).toEqual([{ appLanguage: "English" }]));
  await waitFor(() => expect(isUnsynced()).toBe(false));
  expect(document.documentElement.lang).toBe("en");
});

test("a failed save keeps the language and stays unsynced", async () => {
  // 422, not 5xx: a 5xx is retried with backoff by design, which only delays the same outcome.
  serverSpeaks("Uzbek", 422);
  renderProbe();
  await waitFor(() => expect(chooser).not.toBeNull());

  act(() => chooser!.choose("ru"));

  await waitFor(() => expect(chooser!.error).not.toBeNull());
  expect(currentLocale).toBe("ru");
  expect(isUnsynced()).toBe(true);
});

test("exercise names are requested in the chosen language and refetched on a switch", async () => {
  const langs: (string | null)[] = [];
  serverSpeaks("Uzbek");
  server.use(
    http.get("/api/exercises", ({ request }) => {
      langs.push(new URL(request.url).searchParams.get("lang"));
      return HttpResponse.json([]);
    }),
  );
  renderProbe();
  await waitFor(() => expect(langs).toEqual(["uz"]));

  act(() => chooser!.choose("ru"));

  await waitFor(() => expect(langs).toEqual(["uz", "ru"]));
});

test("the sign-in failure screen is in the stored language", async () => {
  localStorage.setItem(STORAGE_KEY, "ru");
  server.use(http.post("/api/auth/telegram", () => HttpResponse.error()));

  renderApp();

  expect(await screen.findByText(ru.launch.cannotReach)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: ru.common.tryAgain })).toBeInTheDocument();
});


// An older API (a rollback, or the web image going live first) sends no appLanguage; a newer one may
// send a language this build does not know. Either way the app keeps the device's language.
test.each([
  ["no appLanguage at all", (): Record<string, unknown> => {
    const { appLanguage: _omitted, ...older } = profile;
    return older;
  }],
  ["a language this build does not know", (): Record<string, unknown> => ({ ...profile, appLanguage: "Kazakh" })],
])("a profile with %s keeps the device's language and the app running", async (_case, body) => {
  localStorage.setItem(STORAGE_KEY, "ru");
  server.use(http.get("/api/me", () => HttpResponse.json(body())));

  render(<App runtime={createFakeRuntime({ initData: "signed" })} initialEntries={["/profile"]} />);
  // The form shows only once the profile has loaded, which is when the sync runs; act() then
  // flushes the sync's effect and the re-render it causes.
  await screen.findByDisplayValue("74");
  await act(async () => {});

  expect(screen.getByRole("heading", { name: ru.profile.title })).toBeInTheDocument();
  expect(document.documentElement.lang).toBe("ru");
  expect(localStorage.getItem(STORAGE_KEY)).toBe("ru");
});
