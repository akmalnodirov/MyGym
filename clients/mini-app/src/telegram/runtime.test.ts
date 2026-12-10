import { afterEach, expect, test } from "vitest";
import { createRealRuntime } from "./runtime";

// What telegram-web-app.js leaves on window. index.html loads it in every browser, so the object
// exists in a plain tab too; only initData tells a launch from Telegram apart from one.
function installTelegramScript(initData: string): void {
  const button = { show() {}, hide() {}, onClick() {}, offClick() {} };
  window.Telegram = {
    WebApp: {
      initData,
      BackButton: button,
      MainButton: button,
      expand() {},
      enableClosingConfirmation() {},
      disableClosingConfirmation() {},
    },
  };
}

afterEach(() => {
  delete window.Telegram;
});

test("a plain browser tab is told to open the app from the bot instead of trying to sign in", () => {
  installTelegramScript("");

  expect(() => createRealRuntime()).toThrow("Open MyGym from the bot in Telegram.");
});

test("a launch from Telegram builds the runtime around its initData", () => {
  installTelegramScript("query_id=AAtest&hash=abc");

  expect(createRealRuntime().initData).toBe("query_id=AAtest&hash=abc");
});
