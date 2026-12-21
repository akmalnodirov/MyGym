import { afterEach, expect, test, vi } from "vitest";
import { createRealRuntime } from "./runtime";

// What telegram-web-app.js leaves on window. index.html loads it in every browser, so the object
// exists in a plain tab too; only initData tells a launch from Telegram apart from one.
// `extra` adds the optional members a case needs; older clients simply lack them.
function installTelegramScript(
  initData: string,
  extra: Record<string, unknown> = {},
  mainButtonExtra: Record<string, unknown> = {},
): void {
  const button = { show() {}, hide() {}, onClick() {}, offClick() {} };
  window.Telegram = {
    WebApp: {
      initData,
      colorScheme: "light",
      BackButton: button,
      MainButton: { ...button, ...mainButtonExtra },
      expand() {},
      enableClosingConfirmation() {},
      disableClosingConfirmation() {},
      ...extra,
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

test("colorScheme follows the SDK and onThemeChanged forwards its event", () => {
  const handlers = new Map<string, () => void>();
  const offEvent = vi.fn();
  installTelegramScript("query_id=AAtest&hash=abc", {
    colorScheme: "dark",
    onEvent: (event: string, handler: () => void) => handlers.set(event, handler),
    offEvent,
  });
  const runtime = createRealRuntime();
  const callback = vi.fn();

  expect(runtime.colorScheme).toBe("dark");

  const unsubscribe = runtime.onThemeChanged(callback);
  const handler = handlers.get("themeChanged");
  handler?.();
  expect(callback).toHaveBeenCalledTimes(1);

  unsubscribe();
  expect(offEvent).toHaveBeenCalledWith("themeChanged", handler);
});

test("chrome and main-button colours are applied when the client supports them", () => {
  const setHeaderColor = vi.fn();
  const setBackgroundColor = vi.fn();
  const setBottomBarColor = vi.fn();
  const setParams = vi.fn();
  installTelegramScript(
    "query_id=AAtest&hash=abc",
    { setHeaderColor, setBackgroundColor, setBottomBarColor },
    { setParams },
  );
  const runtime = createRealRuntime();

  runtime.setChromeColors("#F2F2F7");
  runtime.setMainButtonColors({ background: "#19803A", text: "#FFFFFF" });

  expect(setHeaderColor).toHaveBeenCalledWith("#F2F2F7");
  expect(setBackgroundColor).toHaveBeenCalledWith("#F2F2F7");
  expect(setBottomBarColor).toHaveBeenCalledWith("#F2F2F7");
  expect(setParams).toHaveBeenCalledWith({ color: "#19803A", text_color: "#FFFFFF" });
});

test("an older client without the colour methods is skipped, not crashed", () => {
  installTelegramScript("query_id=AAtest&hash=abc");
  const runtime = createRealRuntime();

  expect(() => runtime.setChromeColors("#000000")).not.toThrow();
  expect(() => runtime.setMainButtonColors({ background: "#30D158", text: "#000000" })).not.toThrow();
  expect(() => runtime.onThemeChanged(() => {})()).not.toThrow();
});

// The real SDK always defines the colour setters and checks the client version inside them: on a
// 6.1–6.8 client setHeaderColor throws WebAppHeaderColorKeyInvalid for a hex colour. Stubs with
// the methods missing never looked like that.
function versionCheck(clientVersion: string): (version: string) => boolean {
  const parts = (v: string) => v.split(".").map(Number);
  return (version) => {
    const [major = 0, minor = 0] = parts(clientVersion);
    const [wantMajor = 0, wantMinor = 0] = parts(version);
    return major > wantMajor || (major === wantMajor && minor >= wantMinor);
  };
}

test("a 6.2 client gets only the colours it supports, without an exception", () => {
  const setHeaderColor = vi.fn(() => {
    throw new Error("WebAppHeaderColorKeyInvalid");
  });
  const setBackgroundColor = vi.fn();
  const setBottomBarColor = vi.fn();
  installTelegramScript("query_id=AAtest&hash=abc", {
    isVersionAtLeast: versionCheck("6.2"),
    setHeaderColor,
    setBackgroundColor,
    setBottomBarColor,
  });
  const runtime = createRealRuntime();

  expect(() => runtime.setChromeColors("#F2F2F7")).not.toThrow();
  expect(setHeaderColor).not.toHaveBeenCalled();
  expect(setBottomBarColor).not.toHaveBeenCalled();
  expect(setBackgroundColor).toHaveBeenCalledWith("#F2F2F7");
});

test("a colour setter that throws anyway leaves the others applied and the app running", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const setBackgroundColor = vi.fn();
  installTelegramScript("query_id=AAtest&hash=abc", {
    isVersionAtLeast: versionCheck("8.0"),
    setHeaderColor: () => {
      throw new Error("WebAppHeaderColorKeyInvalid");
    },
    setBackgroundColor,
    setBottomBarColor: vi.fn(),
  });
  const runtime = createRealRuntime();

  expect(() => runtime.setChromeColors("#000000")).not.toThrow();
  expect(setBackgroundColor).toHaveBeenCalledWith("#000000");
  expect(warn).toHaveBeenCalled();
  warn.mockRestore();
});

test("haptics map to the SDK's HapticFeedback", () => {
  const impactOccurred = vi.fn();
  const selectionChanged = vi.fn();
  const notificationOccurred = vi.fn();
  installTelegramScript("query_id=AAtest&hash=abc", {
    HapticFeedback: { impactOccurred, selectionChanged, notificationOccurred },
  });
  const runtime = createRealRuntime();

  runtime.impact("light");
  runtime.selectionChanged();
  runtime.notifyError();

  expect(impactOccurred).toHaveBeenCalledWith("light");
  expect(selectionChanged).toHaveBeenCalledTimes(1);
  expect(notificationOccurred).toHaveBeenCalledWith("error");
});

test("haptics are skipped quietly when the client has no HapticFeedback", () => {
  installTelegramScript("query_id=AAtest&hash=abc");
  const runtime = createRealRuntime();

  expect(() => {
    runtime.impact("medium");
    runtime.selectionChanged();
    runtime.notifyError();
  }).not.toThrow();
});

// Dragging the photo down on the crop screen must not minimise the app, so Telegram's own
// swipe-down is switched off there. The methods arrived in Bot API 7.7.
test("vertical swipes are switched on a 7.7 client and skipped on an older one", () => {
  const disableVerticalSwipes = vi.fn();
  const enableVerticalSwipes = vi.fn();
  installTelegramScript("query_id=AAtest&hash=abc", {
    isVersionAtLeast: versionCheck("7.7"),
    disableVerticalSwipes,
    enableVerticalSwipes,
  });
  const runtime = createRealRuntime();

  runtime.setVerticalSwipesEnabled(false);
  runtime.setVerticalSwipesEnabled(true);

  expect(disableVerticalSwipes).toHaveBeenCalledTimes(1);
  expect(enableVerticalSwipes).toHaveBeenCalledTimes(1);

  const older = vi.fn();
  installTelegramScript("query_id=AAtest&hash=abc", {
    isVersionAtLeast: versionCheck("7.6"),
    disableVerticalSwipes: older,
    enableVerticalSwipes: older,
  });
  createRealRuntime().setVerticalSwipesEnabled(false);
  expect(older).not.toHaveBeenCalled();

  installTelegramScript("query_id=AAtest&hash=abc");
  expect(() => createRealRuntime().setVerticalSwipesEnabled(false)).not.toThrow();
});
