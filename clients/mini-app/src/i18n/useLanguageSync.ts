import { useCallback, useEffect, useRef } from "react";
import type { ApiError } from "../api/ApiError";
import { useSetAppLanguage } from "../api/mutations";
import { useProfile } from "../api/queries";
import { useT } from "./I18nProvider";
import { toAppLanguage, toLocale, type Locale } from "./languages";
import { isUnsynced, markSynced, readStoredLocale } from "./languageStore";

/**
 * Reconciles the device's language with the server's once, when the profile first loads.
 *
 * Normally the server wins, so a language chosen on another phone follows the user here. The one
 * exception is a choice this device made but never managed to save: being in the language the user
 * picked matters more than the server's copy, so that choice stays and is sent again.
 */
export function useLanguageSync(): void {
  const profile = useProfile();
  const { locale, setLocale } = useT();
  const save = useSetAppLanguage({ onSaved: markSyncedIfCurrent });
  const reconciled = useRef(false);

  useEffect(() => {
    if (profile.data === undefined || reconciled.current) return;
    reconciled.current = true;

    if (isUnsynced()) {
      save.mutate(toAppLanguage(locale));
      return;
    }
    const serverLocale = toLocale(profile.data.appLanguage);
    if (serverLocale !== null) setLocale(serverLocale, { unsynced: false });
  }, [profile.data, locale, setLocale, save]);
}

/** Mounts {@link useLanguageSync} inside the signed-in tree. */
export function LanguageSync(): null {
  useLanguageSync();
  return null;
}

/** What the Language page calls: switch now, then save; a failed save leaves the choice unsynced. */
export function useChooseLanguage(): { choose: (locale: Locale) => void; error: ApiError | null } {
  const { setLocale } = useT();
  const save = useSetAppLanguage({ onSaved: markSyncedIfCurrent });
  const { mutate } = save;

  const choose = useCallback(
    (next: Locale) => {
      setLocale(next, { unsynced: true });
      mutate(toAppLanguage(next));
    },
    [setLocale, mutate],
  );

  return { choose, error: save.error };
}

// Two quick choices can finish out of order: only the save of the language still chosen may clear
// the flag, or an earlier success would hide a later failure.
function markSyncedIfCurrent(sent: Parameters<typeof toLocale>[0]): void {
  if (readStoredLocale() === toLocale(sent)) markSynced();
}
