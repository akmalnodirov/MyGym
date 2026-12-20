import { useProgram } from "../api/queries";
import { useT } from "../i18n/I18nProvider";

/**
 * The name of a program day, for titling a workout: "Push day".
 *
 * "Workout" when there is nothing to name it by: an ad-hoc session, a day since deleted, or a
 * program that cannot be loaded. A title is never worth an error.
 */
export function useDayLabel(programId: string | null, dayId: string | null): string {
  const program = useProgram(programId ?? "", { enabled: programId !== null && dayId !== null });
  const { t } = useT();
  const fallback = t.common.workout;
  if (programId === null || dayId === null) return fallback;
  return program.data?.days.find((day) => day.id === dayId)?.label ?? fallback;
}
