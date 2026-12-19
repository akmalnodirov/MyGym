import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "../test/msw/server";
import { IDS } from "../test/msw/fixtures";
import { clearTokens } from "./auth/tokenStore";
import { createFakeRuntime, type FakeTelegramRuntime } from "./telegram/fake-runtime";
import { App } from "./App";

let runtime: FakeTelegramRuntime;

beforeEach(() => {
  clearTokens();
  runtime = createFakeRuntime({ initData: "signed" });
});

function launch(at = "/") {
  return render(<App runtime={runtime} initialEntries={[at]} />);
}

describe("routing", () => {
  test("the root route renders Today", async () => {
    launch();

    expect(await screen.findByRole("heading", { name: "Today" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /Push day/ })).toBeInTheDocument();
  });

  test("each route renders its screen", async () => {
    launch("/history");
    expect(await screen.findByRole("heading", { name: "History" })).toBeInTheDocument();

    launch("/profile");
    expect(await screen.findByRole("heading", { name: "Profile" })).toBeInTheDocument();

    launch(`/programs/${IDS.programId}/days/${IDS.dayId}`);
    expect(await screen.findByText("Push day")).toBeInTheDocument();
  });

  test("an unknown path lands on Today rather than on nothing", async () => {
    // Telegram can open a Mini App on a start-parameter path the client does not serve.
    launch("/some/path/we/never/defined");

    expect(await screen.findByRole("heading", { name: "Today" })).toBeInTheDocument();
  });

  test("expand() is called once at launch", async () => {
    launch();
    await screen.findByRole("heading", { name: "Today" });

    expect(runtime.expandCount).toBe(1);
  });

  test("the document is marked with the colour scheme and Telegram's chrome is tinted", async () => {
    runtime.setColorScheme("dark");
    launch();
    await screen.findByRole("heading", { name: "Today" });

    expect(document.documentElement.dataset.scheme).toBe("dark");
    expect(runtime.chromeColor).toBe("#000000");
  });
});

describe("the Telegram back button", () => {
  test("is hidden at the root", async () => {
    launch();
    await screen.findByRole("heading", { name: "Today" });

    expect(runtime.backButton.visible).toBe(false);
  });

  test("is shown after navigating to a pushed screen, and navigates back", async () => {
    launch();
    await userEvent.click(await screen.findByRole("button", { name: /Push day/ }));
    await screen.findByText("Bench press");

    expect(runtime.backButton.visible).toBe(true);

    runtime.backButton.click();

    // The preview also shows "Push day", so wait for it to leave before looking for Today's row.
    await waitFor(() => expect(screen.queryByText("Bench press")).toBeNull());
    expect(await screen.findByRole("button", { name: /Push day/ })).toBeInTheDocument();
    await waitFor(() => expect(runtime.backButton.visible).toBe(false));
  });
});

describe("the tab bar", () => {
  test("every tab root hides the Back button and shows the tab bar", async () => {
    for (const path of ["/", "/history", "/profile"]) {
      const view = launch(path);
      expect(await screen.findByRole("navigation", { name: "Main" })).toBeInTheDocument();
      expect(runtime.backButton.visible).toBe(false);
      view.unmount();
    }
  });

  test("pushed screens hide the tab bar and show Back", async () => {
    launch(`/programs/${IDS.programId}/days/${IDS.dayId}`);
    await screen.findByText("Bench press");

    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
    expect(runtime.backButton.visible).toBe(true);
  });

  test("switching tabs does not stack history", async () => {
    launch();
    const nav = await screen.findByRole("navigation", { name: "Main" });

    await userEvent.click(within(nav).getByRole("button", { name: "History" }));
    await screen.findByRole("heading", { name: "History" });
    expect(runtime.backButton.visible).toBe(false);
    expect(within(nav).getByRole("button", { name: "History" })).toHaveAttribute("aria-current", "page");

    await userEvent.click(within(nav).getByRole("button", { name: "Profile" }));
    await screen.findByRole("heading", { name: "Profile" });
    expect(runtime.backButton.visible).toBe(false);
    expect(within(nav).getByRole("button", { name: "Profile" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("button", { name: "Today" })).not.toHaveAttribute("aria-current");
  });
});

describe("the error boundary", () => {
  test("a screen that throws renders a reload offer instead of a blank app", async () => {
    // A 200 with a body the screen cannot use is the realistic shape of this failure: the session
    // screen reads data.exercises, and null is not iterable.
    server.use(
      http.get("/api/sessions/:id", () =>
        HttpResponse.json({
          id: IDS.sessionId,
          status: "InProgress",
          startedAt: "2026-11-23T09:00:00+00:00",
          completedAt: null,
          programId: null,
          programRevision: null,
          programDayId: null,
          bodyweightAtSession: null,
          workingSetCount: 0,
          exercises: null,
        }),
      ),
    );
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    launch(`/sessions/${IDS.sessionId}`);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something broke on this screen.");
    expect(within(alert).getByRole("button", { name: "Reload" })).toBeInTheDocument();
    // The reassurance matters: the sets really are on the server already.
    expect(alert).toHaveTextContent("Your logged sets are saved.");

    consoleError.mockRestore();
  });
});

describe("the critical path", () => {
  test("sign in, pick today, start, log a working set, finish", async () => {
    // The whole product in one test: everything the athlete does three times a week.
    launch();

    // Today, with Monday's day listed.
    await screen.findByRole("button", { name: /Push day/ });

    // The preview — the screen that replaces the text file.
    await userEvent.click(screen.getByRole("button", { name: /Push day/ }));
    await screen.findByText("Bench press");
    const steps = within(screen.getByRole("list", { name: "Warm-up for Bench press" })).getAllByRole("listitem");
    expect(steps.map((step) => step.textContent)).toEqual(["20 kg × 10", "40 kg × 5", "62.5 kg × 3optional"]);

    // Start, via Telegram's own main button.
    expect(runtime.mainButton.text).toBe("Start workout");
    runtime.mainButton.click();

    // The session screen, pre-filled.
    await waitFor(() => expect(screen.getByText(/0 of 6 working sets/)).toBeInTheDocument());
    const row = screen.getByTestId(`row-${IDS.benchSessionExerciseId}:Working:0`);
    expect(within(row).getByRole("button", { name: /currently 80 kg/ })).toBeInTheDocument();

    // One tap logs it, and the rest timer starts itself.
    await userEvent.click(within(row).getByRole("button", { name: "Log working set 1" }));
    await waitFor(() => expect(screen.getByText(/1 of 6 working sets/)).toBeInTheDocument());
    expect(screen.getByText("Rest 2:00")).toBeInTheDocument();

    // Finish, again via the main button.
    await waitFor(() => expect(runtime.mainButton.text).toBe("Finish workout"));
    runtime.mainButton.click();

    // Back on Today, with no workout open any more.
    await waitFor(() => expect(screen.getByRole("heading", { name: "Today" })).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText("Resume workout")).toBeNull());
  }, 30_000);

  test("a workout left open is offered for resuming on the next launch", async () => {
    await fetch("/api/sessions", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "content-type": "application/json" },
    });

    launch();

    expect(await screen.findByText("Resume workout")).toBeInTheDocument();
    await userEvent.click(screen.getByText("Resume workout"));

    expect(await screen.findByText(/0 of 6 working sets/)).toBeInTheDocument();
  });
});
