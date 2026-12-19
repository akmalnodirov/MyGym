import type { ColorScheme } from "../telegram/runtime";

/**
 * The colours Telegram's own chrome is tinted with: the page background for its header, background
 * and bottom bar, and the accent for its Main button.
 *
 * This is the only copy in TypeScript. `tokens.css` holds the CSS copy of the same values; change
 * both together.
 */
export const PALETTE: Record<ColorScheme, { bg: string; accent: string; onAccent: string }> = {
  light: { bg: "#F2F2F7", accent: "#19803A", onAccent: "#FFFFFF" },
  dark: { bg: "#000000", accent: "#30D158", onAccent: "#000000" },
};
