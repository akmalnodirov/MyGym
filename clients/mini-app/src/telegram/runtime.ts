/**
 * The only Telegram surface the app depends on.
 *
 * `window.Telegram.WebApp` exists only inside Telegram, so every component depends on this
 * interface instead and the two implementations — the real one here, the fake in
 * `fake-runtime.ts` — are the only files that know the difference. Nothing outside this directory
 * may touch `window.Telegram`.
 */

export interface TelegramButton {
  show(): void;
  hide(): void;
  setText(text: string): void;
  showProgress(): void;
  hideProgress(): void;
  /**
   * Registers a click handler and returns its unsubscribe function.
   *
   * Returning the unsubscribe rather than offering a separate `offClick` is deliberate. The Back
   * and Main buttons are single global objects, so a handler left bound after its screen unmounts
   * fires a stale action against a screen that no longer exists — the canonical bug of this
   * platform. Handing back the cleanup makes it impossible to forget at the call site.
   */
  onClick(callback: () => void): () => void;
}

export type ColorScheme = "light" | "dark";

export interface MainButtonColors {
  background: string;
  text: string;
}

export interface TelegramRuntime {
  /** The signed query string Telegram provides; empty outside Telegram. */
  readonly initData: string;
  readonly languageCode: string | null;
  /** The user's Telegram light/dark setting, read live. */
  readonly colorScheme: ColorScheme;
  /** Registers a handler for Telegram's theme change and returns its unsubscribe function. */
  onThemeChanged(callback: () => void): () => void;
  /** Tints Telegram's header, background and bottom bar; each call is skipped on clients without it. */
  setChromeColors(background: string): void;
  setMainButtonColors(colors: MainButtonColors): void;
  /**
   * Turns Telegram's swipe-down-to-minimise on or off. Off while a screen uses vertical drags of its
   * own (the photo crop), so a drag moves the photo rather than closing the app. Skipped before 7.7.
   */
  setVerticalSwipesEnabled(enabled: boolean): void;
  readonly backButton: TelegramButton;
  readonly mainButton: TelegramButton;
  /** True for the development fake, so the provider can render on-page stand-in controls. */
  readonly isFake: boolean;
  expand(): void;
  enableClosingConfirmation(): void;
  disableClosingConfirmation(): void;
  notifySuccess(): void;
  notifyError(): void;
  impact(style: "light" | "medium"): void;
  selectionChanged(): void;
}

// ── The shape of the real SDK, declared rather than imported ───────────────
// telegram-web-app.js is loaded from telegram.org by index.html (Telegram requires it from their
// origin and ships no supported npm package). Only the members used below are declared; widening
// this is a deliberate act, not an accident of an upstream release.

interface TelegramWebAppButton {
  show(): void;
  hide(): void;
  setText?(text: string): void;
  showProgress?(leaveActive?: boolean): void;
  hideProgress?(): void;
  onClick(callback: () => void): void;
  offClick(callback: () => void): void;
  setParams?(params: { color?: string; text_color?: string }): void;
}

interface TelegramWebApp {
  initData: string;
  initDataUnsafe?: { user?: { language_code?: string } };
  colorScheme: string;
  // Theme events and colour setters arrived in later Bot API versions (6.1–7.10). The real SDK
  // defines the setters on every client and throws inside them when the client is too old, so
  // calls are gated on isVersionAtLeast as well as on the member existing.
  isVersionAtLeast?(version: string): boolean;
  onEvent?(event: "themeChanged", handler: () => void): void;
  offEvent?(event: "themeChanged", handler: () => void): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  setBottomBarColor?(color: string): void;
  disableVerticalSwipes?(): void;
  enableVerticalSwipes?(): void;
  BackButton: TelegramWebAppButton;
  MainButton: TelegramWebAppButton;
  expand(): void;
  enableClosingConfirmation(): void;
  disableClosingConfirmation(): void;
  HapticFeedback?: {
    notificationOccurred(type: "error" | "success" | "warning"): void;
    impactOccurred?(style: "light" | "medium" | "heavy" | "rigid" | "soft"): void;
    selectionChanged?(): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  return window.Telegram?.WebApp ?? null;
}

function adaptButton(button: TelegramWebAppButton): TelegramButton {
  return {
    show: () => button.show(),
    hide: () => button.hide(),
    // setText and the progress methods exist on MainButton but not on BackButton. Calling a
    // missing one would throw and take the screen down over a cosmetic concern, so they no-op.
    setText: (text) => button.setText?.(text),
    showProgress: () => button.showProgress?.(),
    hideProgress: () => button.hideProgress?.(),
    onClick: (callback) => {
      button.onClick(callback);
      return () => button.offClick(callback);
    },
  };
}

// The Bot API versions from which each colour setter accepts a hex colour.
const HEADER_HEX_COLOR_VERSION = "6.9";
const BACKGROUND_COLOR_VERSION = "6.1";
const BOTTOM_BAR_COLOR_VERSION = "7.10";
const MAIN_BUTTON_COLOR_VERSION = "6.0";
const VERTICAL_SWIPES_VERSION = "7.7";

/**
 * Tints one piece of Telegram's chrome. A client too old for it is skipped; a client that rejects
 * the colour anyway is logged and skipped too, because chrome colour is cosmetic and must never
 * take the app down (it runs above the error boundary).
 */
function applyColor(webApp: TelegramWebApp, minVersion: string, apply: () => void): void {
  if (webApp.isVersionAtLeast !== undefined && !webApp.isVersionAtLeast(minVersion)) return;
  try {
    apply();
  } catch (error) {
    console.warn(`Telegram rejected a chrome colour (needs Bot API ${minVersion}).`, error);
  }
}

function setVerticalSwipes(webApp: TelegramWebApp, enabled: boolean): void {
  if (webApp.isVersionAtLeast !== undefined && !webApp.isVersionAtLeast(VERTICAL_SWIPES_VERSION)) return;
  try {
    if (enabled) webApp.enableVerticalSwipes?.();
    else webApp.disableVerticalSwipes?.();
  } catch (error) {
    // Losing this only means a downward drag may minimise the app; never worth breaking the screen.
    console.warn(`Telegram rejected the vertical swipe setting (needs Bot API ${VERTICAL_SWIPES_VERSION}).`, error);
  }
}

export function createRealRuntime(): TelegramRuntime {
  const webApp = getTelegramWebApp();
  if (webApp === null) {
    throw new Error(
      "window.Telegram.WebApp is not available. Open this app inside Telegram, or run the " +
        "development server with VITE_TELEGRAM_FAKE=1.",
    );
  }

  // index.html loads telegram-web-app.js in every browser, so the object above exists in a plain
  // tab too. Telegram fills initData on every launch from the bot; without it, sign-in can only
  // fail, and the generic error that followed told the visitor nothing.
  if (webApp.initData === "") {
    throw new Error(
      "Open MyGym from the bot in Telegram." +
        (import.meta.env.DEV ? " For local development, run with VITE_TELEGRAM_FAKE=1." : ""),
    );
  }

  return {
    initData: webApp.initData,
    languageCode: webApp.initDataUnsafe?.user?.language_code ?? null,
    get colorScheme(): ColorScheme {
      return webApp.colorScheme === "dark" ? "dark" : "light";
    },
    onThemeChanged: (callback) => {
      // The same function goes to offEvent, so it is kept rather than re-wrapped.
      const handler = () => callback();
      webApp.onEvent?.("themeChanged", handler);
      return () => webApp.offEvent?.("themeChanged", handler);
    },
    setChromeColors: (background) => {
      applyColor(webApp, HEADER_HEX_COLOR_VERSION, () => webApp.setHeaderColor?.(background));
      applyColor(webApp, BACKGROUND_COLOR_VERSION, () => webApp.setBackgroundColor?.(background));
      applyColor(webApp, BOTTOM_BAR_COLOR_VERSION, () => webApp.setBottomBarColor?.(background));
    },
    setMainButtonColors: ({ background, text }) =>
      applyColor(webApp, MAIN_BUTTON_COLOR_VERSION, () =>
        webApp.MainButton.setParams?.({ color: background, text_color: text }),
      ),
    setVerticalSwipesEnabled: (enabled) => setVerticalSwipes(webApp, enabled),
    backButton: adaptButton(webApp.BackButton),
    mainButton: adaptButton(webApp.MainButton),
    isFake: false,
    expand: () => webApp.expand(),
    enableClosingConfirmation: () => webApp.enableClosingConfirmation(),
    disableClosingConfirmation: () => webApp.disableClosingConfirmation(),
    notifySuccess: () => webApp.HapticFeedback?.notificationOccurred("success"),
    notifyError: () => webApp.HapticFeedback?.notificationOccurred("error"),
    impact: (style) => webApp.HapticFeedback?.impactOccurred?.(style),
    selectionChanged: () => webApp.HapticFeedback?.selectionChanged?.(),
  };
}
