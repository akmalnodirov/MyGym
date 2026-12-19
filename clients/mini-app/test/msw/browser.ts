import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";
import { scenarioHandlers } from "./scenarios";

// Scenario handlers come first, so they win over the defaults they override.
const scenario = new URLSearchParams(window.location.search).get("scenario");

export const worker = setupWorker(...scenarioHandlers(scenario), ...handlers);
