import { useCurrentSession, useProgram, useProgramSummaries, useWeekSessions } from "../api/queries";
import { EmptyState } from "../ui/EmptyState";
import { ErrorBanner } from "../ui/ErrorBanner";
import { Skeleton } from "../ui/Skeleton";
import { chooseHero } from "./chooseHero";
import { TodayHero } from "./TodayHero";
import { WeekGroup } from "./WeekGroup";
import { weekProgress } from "./weekProgress";

export interface TodayScreenProps {
  onOpenDay: (programId: string, dayId: string) => void;
  onResume: (sessionId: string) => void;
}

function Loading() {
  return (
    <>
      <p className="visually-hidden" role="status">
        Loading…
      </p>
      <Skeleton rows={4} />
    </>
  );
}

export function TodayScreen({ onOpenDay, onResume }: TodayScreenProps) {
  const now = new Date();
  const summaries = useProgramSummaries();
  const current = useCurrentSession();
  const week = useWeekSessions(now);

  const active = summaries.data?.find((program) => program.status === "Active" && program.isOwnedByMe);
  const program = useProgram(active?.id ?? "", { enabled: active !== undefined });

  const header = (
    <header>
      <h1 className="large-title">Today</h1>
      <p className="subhead">{now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</p>
    </header>
  );

  if (summaries.isError) {
    return (
      <div className="screen">
        {header}
        <ErrorBanner message="Could not load your programs." onRetry={() => void summaries.refetch()} />
      </div>
    );
  }

  // The week's sessions decide "Done for today", so the hero waits for them rather than flashing
  // an invitation to repeat a finished workout. If they fail, the screen goes on without them.
  const programPending = active !== undefined && program.isPending;
  if (!summaries.isSuccess || !current.isSuccess || week.isPending || programPending) {
    return (
      <div className="screen">
        {header}
        <Loading />
      </div>
    );
  }

  const programData = program.data ?? null;
  const hero = chooseHero({
    current: current.data,
    program: active === undefined ? null : programData,
    weekSessions: week.data ?? [],
    now,
  });
  const days = programData?.days ?? [];
  const todaysDayId = hero.kind === "today" ? hero.day.id : null;

  return (
    <div className="screen">
      {header}
      <TodayHero hero={hero} programId={programData?.id ?? null} onOpenDay={onOpenDay} onResume={onResume} />

      {active === undefined ? (
        <EmptyState title="No active program">
          <p>
            Create a program and activate it, then today&apos;s workout will show up here. Programs
            are set up through the API for now.
          </p>
        </EmptyState>
      ) : programData === null ? (
        <ErrorBanner message="Could not load your program." onRetry={() => void program.refetch()} />
      ) : days.length === 0 ? (
        <EmptyState title={programData.name}>
          <p>This program has no training days yet.</p>
        </EmptyState>
      ) : (
        <WeekGroup
          title={days.some((day) => day.dayOfWeek !== null) ? "This week" : "Your workouts"}
          days={days}
          todaysDayId={todaysDayId}
          progress={weekProgress(week.data ?? [], days, now)}
          onOpenDay={(dayId) => onOpenDay(programData.id, dayId)}
        />
      )}
    </div>
  );
}
