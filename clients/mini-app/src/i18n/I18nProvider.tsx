import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Messages } from "./en";
import { CATALOGUES } from "./catalogues";
import { DEFAULT_LOCALE, type Locale } from "./languages";
import { readStoredLocale, storeLocale } from "./languageStore";

interface I18nValue {
  t: Messages;
  locale: Locale;
  /** Switches the app now and remembers it; `unsynced` marks a choice the server has yet to confirm. */
  setLocale: (locale: Locale, opts: { unsynced: boolean }) => void;
}

const I18nContext = createContext<I18nValue | null>(null);

/**
 * Holds the app's language. It sits above sign-in, so the launch and sign-in screens already speak
 * the language last used on this device; once the profile loads, `useLanguageSync` reconciles it
 * with the server.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => readStoredLocale() ?? DEFAULT_LOCALE);

  const setLocale = useCallback((next: Locale, opts: { unsynced: boolean }) => {
    storeLocale(next, opts);
    setLocaleState(next);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // The fallback is a last line of defence: a missing catalogue would blank every screen, including
  // the error screen that should explain it.
  const value = useMemo(
    () => ({ t: CATALOGUES[locale] ?? CATALOGUES[DEFAULT_LOCALE], locale, setLocale }),
    [locale, setLocale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT(): I18nValue {
  const value = useContext(I18nContext);
  if (value === null) throw new Error("useT must be used inside an I18nProvider.");
  return value;
}
