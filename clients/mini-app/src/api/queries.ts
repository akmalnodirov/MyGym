import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { components } from "./generated";
import { useApi } from "../auth/AuthProvider";
import { useT } from "../i18n/I18nProvider";
import { qk } from "./queryKeys";
import { weekWindow } from "../today/weekWindow";

type Profile = components["schemas"]["ProfileResponse"];
type ExerciseSummary = components["schemas"]["ExerciseSummary"];
type Program = components["schemas"]["ProgramResponse"];
type ProgramSummary = components["schemas"]["ProgramSummaryResponse"];
type DayPreview = components["schemas"]["DayPreviewResponse"];
type Session = components["schemas"]["SessionResponse"];
type SessionSummary = components["schemas"]["SessionSummaryResponse"];

export function useProfile(): UseQueryResult<Profile> {
  const api = useApi();
  return useQuery({
    queryKey: qk.profile(),
    queryFn: () => api.request<Profile>("/me"),
    // The profile changes when the athlete changes it, which is rare and goes through a mutation
    // that invalidates this key anyway.
    staleTime: 5 * 60_000,
  });
}

export function useProgramSummaries(): UseQueryResult<ProgramSummary[]> {
  const api = useApi();
  return useQuery({
    queryKey: qk.programs(),
    queryFn: () => api.request<ProgramSummary[]>("/programs"),
  });
}

export function useProgram(id: string, options?: { enabled?: boolean }): UseQueryResult<Program> {
  const api = useApi();
  return useQuery({
    queryKey: qk.program(id),
    queryFn: () => api.request<Program>(`/programs/${id}`),
    // Today's screen only knows the program id after its summary list arrives, so the query has to
    // be declarable before it is runnable.
    enabled: (options?.enabled ?? true) && id.length > 0,
  });
}

export function useDayPreview(programId: string, dayId: string): UseQueryResult<DayPreview> {
  const api = useApi();
  return useQuery({
    queryKey: qk.dayPreview(programId, dayId),
    queryFn: () => api.request<DayPreview>(`/programs/${programId}/days/${dayId}/preview`),
  });
}

/**
 * Resolves to `null` when no workout is in progress.
 *
 * The API answers 204 in that case and the client turns an empty body into `null`, so "no
 * session" arrives as data rather than as an error the Today screen would have to interpret.
 */
export function useCurrentSession(): UseQueryResult<Session | null> {
  const api = useApi();
  return useQuery({
    queryKey: qk.currentSession(),
    queryFn: () => api.request<Session | null>("/sessions/current"),
    // Short, because resuming a workout is the one thing that must not be stale.
    staleTime: 5_000,
  });
}

export function useSession(id: string, options?: { enabled?: boolean }): UseQueryResult<Session> {
  const api = useApi();
  return useQuery({
    queryKey: qk.session(id),
    queryFn: () => api.request<Session>(`/sessions/${id}`),
    enabled: options?.enabled ?? true,
  });
}

export function useSessionSummaries(page: number): UseQueryResult<SessionSummary[]> {
  const api = useApi();
  return useQuery({
    queryKey: qk.sessions(page),
    queryFn: () => api.request<SessionSummary[]>(`/sessions?page=${page}&pageSize=20`),
  });
}

// A week holds at most a handful of workouts; 50 leaves room for a busy one without paging.
const WEEK_PAGE_SIZE = 50;

const MS_PER_DAY = 86_400_000;

/**
 * This week's sessions (local Monday to Monday), for the weekly ring and "Done for today". The
 * API filters on startedAt, so the request reaches back a day further: a workout begun late on
 * Sunday and finished after midnight is "done today" on Monday. weekProgress applies the exact
 * week itself, so the extra day never counts towards the ring.
 */
export function useWeekSessions(now: Date): UseQueryResult<SessionSummary[]> {
  const api = useApi();
  const { start, end } = weekWindow(now);
  const from = new Date(start.getTime() - MS_PER_DAY).toISOString();
  const to = end.toISOString();
  return useQuery({
    queryKey: qk.weekSessions(from),
    queryFn: () =>
      api.request<SessionSummary[]>(
        `/sessions?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&page=1&pageSize=${WEEK_PAGE_SIZE}`,
      ),
  });
}

/**
 * The exercise catalog, as an id-to-name lookup.
 *
 * Neither the day preview nor the session response carries an exercise name — only an id — so the
 * client has to hold the catalog. It is seeded, shared between all users and effectively
 * immutable, hence `staleTime: Infinity`: one fetch per launch, reused by every screen.
 */
export function useExerciseNames(): {
  nameFor: (id: string) => string;
  isLoading: boolean;
} {
  const api = useApi();
  // The app's chosen language, not Telegram's: the names follow the language the user picked.
  const { locale: lang, t } = useT();

  const query = useQuery({
    queryKey: qk.exercises(lang),
    queryFn: () => api.request<ExerciseSummary[]>(`/exercises?lang=${encodeURIComponent(lang)}`),
    staleTime: Number.POSITIVE_INFINITY,
    // After a language switch, keep showing the names already loaded until the new language's
    // arrive: a workout with no signal must never turn into "Unknown exercise".
    placeholderData: (previous) => previous,
  });

  const byId = new Map((query.data ?? []).map((exercise) => [exercise.id, exercise.name]));

  return {
    // A missing name is cosmetic; a thrown error here would take down the whole workout screen.
    nameFor: (id: string) => byId.get(id) ?? t.common.unknownExercise,
    isLoading: query.isLoading,
  };
}
