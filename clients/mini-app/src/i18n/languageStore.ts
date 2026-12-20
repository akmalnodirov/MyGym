import { isLocale, type Locale } from "./languages";

export const STORAGE_KEY = "mygym.appLanguage";
export const UNSYNCED_KEY = "mygym.appLanguageUnsynced";

// Every access is guarded: a WebView can refuse storage (private mode, quota, policy), and losing the
// remembered language must never take the app down with it.

export function readStoredLocale(): Locale | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isLocale(value) ? value : null;
  } catch {
    return null;
  }
}

export function storeLocale(locale: Locale, { unsynced }: { unsynced: boolean }): void {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
    if (unsynced) localStorage.setItem(UNSYNCED_KEY, "1");
    else localStorage.removeItem(UNSYNCED_KEY);
  } catch {
    // The choice still applies for this visit; it just won't be remembered.
  }
}

/** True while the device holds a choice the server has not confirmed: it then beats the server's. */
export function isUnsynced(): boolean {
  try {
    return localStorage.getItem(UNSYNCED_KEY) === "1";
  } catch {
    return false;
  }
}

export function markSynced(): void {
  try {
    localStorage.removeItem(UNSYNCED_KEY);
  } catch {
    // Nothing to do: an unremovable flag only means one redundant save at the next launch.
  }
}
