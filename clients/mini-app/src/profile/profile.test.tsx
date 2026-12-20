import { beforeEach, describe, expect, test } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "../../test/msw/server";
import { IDS, openSession, profile } from "../../test/msw/fixtures";
import { App } from "../App";
import { createQueryClient } from "../api/queryClient";
import { AuthProvider } from "../auth/AuthProvider";
import { clearTokens } from "../auth/tokenStore";
import { I18nProvider, useT } from "../i18n/I18nProvider";
import { en } from "../i18n/en";
import { ru } from "../i18n/ru";
import { uz } from "../i18n/uz";
import { isUnsynced } from "../i18n/languageStore";
import { PendingSetIdsProvider } from "../session/PendingSetIdsProvider";
import { RestTimerProvider } from "../session/RestTimerProvider";
import { SessionScreen } from "../session/SessionScreen";
import { TelegramProvider } from "../telegram/TelegramProvider";
import { createFakeRuntime, type FakeTelegramRuntime } from "../telegram/fake-runtime";

let runtime: FakeTelegramRuntime;
const putBodies: unknown[] = [];

beforeEach(() => {
  clearTokens();
  runtime = createFakeRuntime({ initData: "signed" });
  putBodies.length = 0;
});

function saveLanguageAnswers(status: number) {
  server.use(
    http.put("/api/me/app-language", async ({ request }) => {
      const body = (await request.json()) as { appLanguage: "Uzbek" | "Russian" | "English" };
      putBodies.push(body);
      if (status !== 200) {
        return HttpResponse.json(
          { title: "rejected", status, errorCode: "profile.app_language_invalid" },
          { status },
        );
      }
      return HttpResponse.json({ ...profile, appLanguage: body.appLanguage });
    }),
  );
}

// The memory router starts on the last entry, so Profile is underneath, as after a real tap.
function openLanguagePage() {
  return render(<App runtime={runtime} initialEntries={["/profile", "/profile/language"]} />);
}

describe("the Language page", () => {
  test("choosing Русский switches the app, saves it, and goes back", async () => {
    saveLanguageAnswers(200);
    openLanguagePage();

    await userEvent.click(await screen.findByRole("button", { name: /Русский/ }));

    expect(await screen.findByRole("heading", { name: ru.profile.title })).toBeInTheDocument();
    // The tab bar shows only on a tab root, so this is Profile, not the Language page.
    expect(screen.getByRole("button", { name: ru.tabs.today })).toBeInTheDocument();
    await waitFor(() => expect(putBodies).toEqual([{ appLanguage: "Russian" }]));
    // The page has gone by the time the save succeeds; the flag must still clear.
    await waitFor(() => expect(isUnsynced()).toBe(false));
  });

  test("the current language is checked", async () => {
    openLanguagePage();

    const english = await screen.findByRole("button", { name: /English/ });
    expect(english).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: /Русский/ })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", { name: /O'zbekcha/ })).not.toHaveAttribute("aria-current");
  });

  test("a failed save keeps the new language and says so on Profile", async () => {
    saveLanguageAnswers(422);
    openLanguagePage();

    await userEvent.click(await screen.findByRole("button", { name: /Русский/ }));

    expect(await screen.findByRole("heading", { name: ru.profile.title })).toBeInTheDocument();
    expect(await screen.findByText(ru.profile.languageNotSaved)).toBeInTheDocument();
    expect(isUnsynced()).toBe(true);
  });
});

describe("the Profile draft", () => {
  test("an unsaved Profile edit survives a visit to the Language page", async () => {
    render(<App runtime={runtime} initialEntries={["/profile"]} />);
    const bodyweight = await screen.findByDisplayValue("74");
    await userEvent.clear(bodyweight);
    await userEvent.type(bodyweight, "76.5");

    await userEvent.click(screen.getByRole("button", { name: new RegExp(en.profile.language) }));
    await screen.findByRole("heading", { name: en.profile.language });
    runtime.backButton.click();

    expect(await screen.findByDisplayValue("76.5")).toBeInTheDocument();
    expect(runtime.mainButton.visible).toBe(true);
    expect(runtime.mainButton.text).toBe(en.profile.save);
  });
});

// Review Focus 1: a language switch re-renders everything, and nothing a workout holds may go.
describe("switching language in the middle of a workout", () => {
  let switchTo: ((locale: "uz" | "ru" | "en") => void) | null = null;

  function Switcher() {
    const { setLocale } = useT();
    switchTo = (locale) => setLocale(locale, { unsynced: false });
    return null;
  }

  test("keeps the session, its logged sets and the running rest timer", async () => {
    openSession();
    render(
      <TelegramProvider runtime={runtime}>
        <I18nProvider>
          <QueryClientProvider client={createQueryClient()}>
            <AuthProvider>
              <RestTimerProvider>
                <PendingSetIdsProvider>
                  <Switcher />
                  <SessionScreen sessionId={IDS.sessionId} onLeave={() => undefined} />
                </PendingSetIdsProvider>
              </RestTimerProvider>
            </AuthProvider>
          </QueryClientProvider>
        </I18nProvider>
      </TelegramProvider>,
    );

    const row = await screen.findByTestId(`row-${IDS.benchSessionExerciseId}:Working:0`);
    await userEvent.click(within(row).getByRole("button", { name: "Log working set 1" }));
    await waitFor(() => expect(screen.getByText(/1 of 6 working sets/)).toBeInTheDocument());
    expect(screen.getByText(/^Rest \d:\d\d$/)).toBeInTheDocument();
    expect(runtime.mainButton.text).toBe(en.session.finish);

    switchTo?.("uz");

    await waitFor(() => expect(runtime.mainButton.text).toBe(uz.session.finish));
    expect(screen.getByText(/^Dam \d:\d\d$/)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(uz.session.progress(1, 6)))).toBeInTheDocument();
    expect(screen.getByTestId(`row-${IDS.benchSessionExerciseId}:Working:0`)).toHaveClass("set-row--logged");
  });
});
