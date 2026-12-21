import type { Messages } from "../i18n/en";

/**
 * The backend's stable error codes, mapped to what the athlete reads and what the app does next.
 *
 * Codes come from the API's ProblemDetails `errorCode` extension. They are the contract; the
 * `title` alongside them is a human message that may be reworded, and HTTP status alone is
 * ambiguous — 409 by itself covers nine of these.
 *
 * An unmapped code must degrade to a usable screen. The backend will gain codes this client has
 * never seen, and a missing table entry is not a reason to show a crash.
 */

export type RecoveryAction =
  /** Show the message; the athlete decides what to do. */
  | "none"
  /** A workout is already open — go to it instead of reporting a failure. */
  | "resumeCurrentSession"
  /** This session was closed elsewhere; reload it and fall back to read-only. */
  | "refetchReadOnly"
  /** The addressed thing is gone; return to Today rather than leaving a dead screen. */
  | "goHome"
  /** Exchange initData again. */
  | "reauthenticate";

interface CodeEntry {
  recovery: RecoveryAction;
}

const CODES: Record<string, CodeEntry> = {
  // ── Session state ───────────────────────────────────────────────────────
  "session.already_in_progress": { recovery: "resumeCurrentSession" },
  "session.closed": { recovery: "refetchReadOnly" },
  "session.needs_at_least_one_working_set": { recovery: "none" },
  "session.needs_at_least_one_exercise": { recovery: "none" },

  // ── Gone ────────────────────────────────────────────────────────────────
  "session.not_found": { recovery: "goHome" },
  "session.exercise_not_found": { recovery: "goHome" },
  "set.not_found": { recovery: "goHome" },
  "program.not_found": { recovery: "goHome" },
  "program.day_not_found": { recovery: "goHome" },
  "exercise.not_found": { recovery: "goHome" },

  // ── Authentication ──────────────────────────────────────────────────────
  "auth.refresh_token_invalid": { recovery: "reauthenticate" },
  "auth.init_data_expired": { recovery: "reauthenticate" },
  "auth.init_data_signature_invalid": { recovery: "reauthenticate" },
  "auth.init_data_malformed": { recovery: "none" },

  // ── Set values ──────────────────────────────────────────────────────────
  "set.reps_out_of_bounds": { recovery: "none" },
  "set.rir_out_of_bounds": { recovery: "none" },
  "set.kind_invalid": { recovery: "none" },

  // ── Program state ───────────────────────────────────────────────────────
  "program.already_active": { recovery: "none" },
  "program.archived": { recovery: "none" },
  "program.not_editable": { recovery: "none" },
  "program.edit_conflict": { recovery: "none" },
  "program.needs_at_least_one_day": { recovery: "none" },
  "program.day_needs_at_least_one_prescription": { recovery: "none" },

  // ── Profile ─────────────────────────────────────────────────────────────
  "profile.time_zone_unknown": { recovery: "none" },
  "profile.weight_unit_invalid": { recovery: "none" },
  "profile.birth_year_out_of_bounds": { recovery: "none" },
  "profile.available_days_out_of_bounds": { recovery: "none" },
  "profile.session_minutes_out_of_bounds": { recovery: "none" },
  "profile.experience_level_invalid": { recovery: "none" },
  "profile.app_language_invalid": { recovery: "none" },
  "avatar.file_missing": { recovery: "none" },
  "avatar.too_large": { recovery: "none" },
  "avatar.type_unsupported": { recovery: "none" },
  "avatar.dimensions_invalid": { recovery: "none" },
};

/**
 * What the athlete reads for a code, in the app's language. The words live in the catalogues
 * (`t.errors`); an unmapped code reads as the generic message rather than a crash.
 */
export function messageFor(code: string | null, t: Messages): string {
  if (code === null || code.length === 0) return t.common.somethingWentWrong;
  const errors: Record<string, string | undefined> = t.errors;
  return errors[code] ?? t.common.somethingWentWrong;
}

export function recoveryForCode(code: string | null): RecoveryAction {
  if (code === null || code.length === 0) return "none";
  return CODES[code]?.recovery ?? "none";
}

/** Every code this client maps, for the test that each has a message in every language. */
export const KNOWN_CODES: readonly string[] = Object.keys(CODES);
