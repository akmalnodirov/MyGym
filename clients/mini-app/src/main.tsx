import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { resolveRuntime } from "./telegram/fake-runtime";
import { CATALOGUES } from "./i18n/catalogues";
import { DEFAULT_LOCALE } from "./i18n/languages";
import { readStoredLocale } from "./i18n/languageStore";
import "./app.css";

function showLaunchMessage(root: HTMLElement, message: string): void {
  const card = document.createElement("div");
  card.className = "launch-card";
  const name = document.createElement("h1");
  name.className = "launch-card__name";
  name.textContent = CATALOGUES[readStoredLocale() ?? DEFAULT_LOCALE].app.name;
  const text = document.createElement("p");
  text.className = "launch-card__message";
  text.textContent = message;
  card.append(name, text);
  root.className = "screen screen--centred";
  root.replaceChildren(card);
}

async function start(): Promise<void> {
  // Mocks are opt-in and dynamically imported, so no handler, fixture or worker reaches the
  // production bundle. Run with VITE_USE_MSW=1 to serve the app from fixtures.
  let initialPickedPhoto = null;
  if (import.meta.env.VITE_USE_MSW === "1") {
    const { worker, scenarioPickedPhoto } = await import("../test/msw/browser");
    await worker.start({ onUnhandledFrame: "warn" });
    initialPickedPhoto = await scenarioPickedPhoto();
  }

  const root = document.getElementById("root");
  if (!root) throw new Error("#root is missing from index.html");

  let runtime;
  try {
    // Resolved before the first render so the app never has to handle a half-present runtime.
    runtime = await resolveRuntime();
  } catch (error) {
    // The one failure the app cannot route around: it is not running inside Telegram and no fake
    // was requested. Say so plainly rather than rendering a broken shell. Plain DOM, not React:
    // this runs exactly when the app could not start.
    // Before React, so the catalogue is read directly, in the language last used on this device.
    // Development keeps the runtime's own English message, which says how to run the app locally.
    const t = CATALOGUES[readStoredLocale() ?? DEFAULT_LOCALE];
    showLaunchMessage(
      root,
      import.meta.env.DEV && error instanceof Error ? error.message : t.launch.openFromBot,
    );
    return;
  }

  createRoot(root).render(
    <StrictMode>
      <App runtime={runtime} initialPickedPhoto={initialPickedPhoto} />
    </StrictMode>,
  );
}

void start();
