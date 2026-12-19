import { useProgram } from "../api/queries";

const FALLBACK_LABEL = "Workout";

/**
 * The name of a program day, for titling a workout: "Push day".
 *
 * "Workout" when there is nothing to name it by: an ad-hoc session, a day since deleted, or a
 * program that cannot be loaded. A title is never worth an error.
 */
export function useDayLabel(programId: string | null, dayId: string | null): string {
  const program = useProgram(programId ?? "", { enabled: programId !== null && dayId !== null });
  if (programId === null || dayId === null) return FALLBACK_LABEL;
  return program.data?.days.find((day) => day.id === dayId)?.label ?? FALLBACK_LABEL;
}
