import type { components } from "../api/generated";
import { Badge } from "../ui/Badge";
import { HeroCard } from "../ui/HeroCard";
import { Icon } from "../ui/Icon";
import type { Hero } from "./chooseHero";
import { useDayLabel } from "./useDayLabel";
import { useT } from "../i18n/I18nProvider";
import { longWeekday } from "../i18n/dates";
import type { Messages } from "../i18n/en";
import type { Locale } from "../i18n/languages";

type ProgramDay = components["schemas"]["ProgramDayResponse"];
type Session = components["schemas"]["SessionResponse"];

const MS_PER_MINUTE = 60_000;

function workingSetTotal(day: ProgramDay): number {
  return day.prescriptions.reduce((total, prescription) => total + prescription.workingSetCount, 0);
}

function nextLine(next: ProgramDay | null, t: Messages, locale: Locale): string | null {
  return next === null || next.dayOfWeek === null ? null : t.today.next(longWeekday(next.dayOfWeek, locale), next.label);
}

function ResumeHero({ session, onResume }: { session: Session; onResume: (sessionId: string) => void }) {
  const label = useDayLabel(session.programId, session.programDayId);
  const { t } = useT();
  return (
    <HeroCard
      eyebrow={t.today.resume}
      title={label}
      meta={
        <>
          <Badge>{t.common.inProgress}</Badge> {t.today.soFar(session.workingSetCount)}
        </>
      }
      action={{ label: t.today.resumeWorkout, onClick: () => onResume(session.id) }}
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
  const { t, locale } = useT();
  switch (hero.kind) {
    case "resume":
      return <ResumeHero session={hero.session} onResume={onResume} />;
    case "doneToday": {
      const { session, next } = hero;
      const minutes =
        session.completedAt === null
          ? null
          : Math.round((Date.parse(session.completedAt) - Date.parse(session.startedAt)) / MS_PER_MINUTE);
      const upcoming = nextLine(next, t, locale);
      return (
        <HeroCard
          eyebrow={t.today.title}
          title={t.today.doneForToday}
          icon={<Icon name="check" size={24} />}
          meta={
            <>
              <span className="hero-card__line">
                {t.today.workingSets(session.workingSetCount)}
                {minutes === null ? "" : ` · ${t.common.minutes(minutes)}`}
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
          eyebrow={t.today.title}
          title={day.label}
          meta={t.today.dayMeta(day.prescriptions.length, workingSetTotal(day))}
          {...(programId === null
            ? {}
            : { action: { label: t.today.viewWorkout, onClick: () => onOpenDay(programId, day.id) } })}
        />
      );
    }
    case "restDay":
      return <HeroCard eyebrow={t.today.title} title={t.today.restDay} meta={nextLine(hero.next, t, locale) ?? undefined} />;
    case "unscheduled":
    case "noProgram":
      return null;
  }
}
