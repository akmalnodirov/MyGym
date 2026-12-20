import { setupWorker } from "msw/browser";
import { handlers, setMockAppLanguage } from "./handlers";
import { scenarioHandlers } from "./scenarios";
import { isLocale, toAppLanguage } from "../../src/i18n/languages";
import { storeLocale } from "../../src/i18n/languageStore";

const params = new URLSearchParams(window.location.search);

// `?lang=uz|ru|en` opens the mocks in that language. Both sides are set, because once the profile
// loads the server's language wins over the one stored on the device.
const lang = params.get("lang");
if (isLocale(lang)) {
  storeLocale(lang, { unsynced: false });
  setMockAppLanguage(toAppLanguage(lang));
}

// Scenario handlers come first, so they win over the defaults they override.
export const worker = setupWorker(...scenarioHandlers(params.get("scenario")), ...handlers);
