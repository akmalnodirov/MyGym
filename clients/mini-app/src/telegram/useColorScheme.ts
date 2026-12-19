import { useCallback, useEffect, useSyncExternalStore } from "react";
import { PALETTE } from "../styles/palette";
import type { ColorScheme } from "./runtime";
import { useTelegram } from "./TelegramProvider";

/**
 * Follows the user's Telegram light/dark setting with the app's own palette.
 *
 * It marks `<html data-scheme>`, which switches the CSS tokens, and tints Telegram's header,
 * background, bottom bar and Main button to match, so the native chrome does not stay in the
 * user's Telegram colours around a page in ours. Everything re-applies when Telegram reports a
 * theme change, mid-workout included.
 */
export function useColorScheme(): ColorScheme {
  const runtime = useTelegram();
  const subscribe = useCallback((onChange: () => void) => runtime.onThemeChanged(onChange), [runtime]);
  const scheme = useSyncExternalStore(subscribe, () => runtime.colorScheme);

  useEffect(() => {
    const colours = PALETTE[scheme];
    document.documentElement.dataset.scheme = scheme;
    runtime.setChromeColors(colours.bg);
    runtime.setMainButtonColors({ background: colours.accent, text: colours.onAccent });
  }, [runtime, scheme]);

  return scheme;
}
