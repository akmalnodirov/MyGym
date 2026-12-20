import type { components } from "../api/generated";

export type AppLanguage = components["schemas"]["AppLanguage"];

/** The app's languages, as BCP 47 tags for `Intl` and `<html lang>`. */
export type Locale = "uz" | "ru" | "en";

/** The owner's chosen default for everyone, whatever Telegram or the phone says. */
export const DEFAULT_LOCALE: Locale = "uz";

export const LOCALES: readonly Locale[] = ["uz", "ru", "en"];

/** Each language named in itself, so a user can find their own whatever the current language. */
export const LANGUAGE_NAMES: Record<Locale, string> = { uz: "O'zbekcha", ru: "Русский", en: "English" };

const TO_LOCALE = new Map<string, Locale>([
  ["Uzbek", "uz"],
  ["Russian", "ru"],
  ["English", "en"],
]);
const TO_APP_LANGUAGE: Record<Locale, AppLanguage> = { uz: "Uzbek", ru: "Russian", en: "English" };

/**
 * The locale for the server's language, or null when there is none this build knows: an older API
 * sends no `appLanguage`, a newer one may add a language. The caller then keeps what it has.
 */
export function toLocale(language: AppLanguage | string | undefined): Locale | null {
  return language === undefined ? null : (TO_LOCALE.get(language) ?? null);
}

export function toAppLanguage(locale: Locale): AppLanguage {
  return TO_APP_LANGUAGE[locale];
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}
