import type { components } from "../api/generated";
import { Badge } from "../ui/Badge";
import { HeroCard } from "../ui/HeroCard";
import { Icon } from "../ui/Icon";
import type { Hero } from "./chooseHero";
import { useDayLabel } from "./useDayLabel";

type ProgramDay = components["schemas"]["ProgramDayResponse"];
type Session = components["schemas"]["SessionResponse"];

const MS_PER_MINUTE = 60_000;

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function workingSetTotal(day: ProgramDay): number {
  return day.prescriptions.reduce((total, prescription) => total + prescription.workingSetCount, 0);
}

function nextLine(next: ProgramDay | null): string | null {
  return next === null || next.dayOfWeek === null ? null : `Next: ${next.dayOfWeek} · ${next.label}`;
}

function ResumeHero({ session, onResume }: { session: Session; onResume: (sessionId: string) => void }) {
  const label = useDayLabel(session.programId, session.programDayId);
  return (
    <HeroCard
      eyebrow="Resume"
      title={label}
      meta={
        <>
          <Badge>In progress</Badge> {plural(session.workingSetCount, "working set")} so far
        </>
      }
      action={{ label: "Resume workout", onClick: () => onResume(session.id) }}
    />
  );
}

/** The card that leads Today, for every kind chooseHero can return except those with no card. */
export function TodayHero({
  hero,
  programId,
  onOpenDay,
  onResume,
}: {
  hero: Hero;
  programId: string | null;
  onOpenDay: (programId: string, dayId: string) => void;
  onResume: (sessionId: string) => void;
}) {
  switch (hero.kind) {
    case "resume":
      return <ResumeHero session={hero.session} onResume={onResume} />;
    case "doneToday": {
      const { session, next } = hero;
      const minutes =
        session.completedAt === null
          ? null
          : Math.round((Date.parse(session.completedAt) - Date.parse(session.startedAt)) / MS_PER_MINUTE);
      const upcoming = nextLine(next);
      return (
        <HeroCard
          eyebrow="Today"
          title="Done for today"
          icon={<Icon name="check" size={24} />}
          meta={
            <>
              <span className="hero-card__line">
                {plural(session.workingSetCount, "working set")}
                {minutes === null ? "" : ` · ${minutes} min`}
              </span>
              {upcoming === null ? null : <span className="hero-card__line">{upcoming}</span>}
            </>
          }
        />
      );
    }
    case "today": {
      const { day } = hero;
      return (
        <HeroCard
          eyebrow="Today"
          title={day.label}
          meta={`${plural(day.prescriptions.length, "exercise")} · ${plural(workingSetTotal(day), "set")}`}
          {...(programId === null
            ? {}
            : { action: { label: "View workout", onClick: () => onOpenDay(programId, day.id) } })}
        />
      );
    }
    case "restDay":
      return <HeroCard eyebrow="Today" title="Rest day" meta={nextLine(hero.next) ?? undefined} />;
    case "unscheduled":
    case "noProgram":
      return null;
  }
}
