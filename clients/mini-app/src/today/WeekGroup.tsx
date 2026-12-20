import type { components } from "../api/generated";
import { ListGroup } from "../ui/ListGroup";
import { ListRow } from "../ui/ListRow";
import { ProgressRing } from "../ui/ProgressRing";
import { orderWeek } from "./orderWeek";
import { useT } from "../i18n/I18nProvider";
import { shortWeekday } from "../i18n/dates";

type ProgramDay = components["schemas"]["ProgramDayResponse"];

/** The week as a grouped list: the progress row, then each day, today's badged. */
export function WeekGroup({
  title,
  days,
  todaysDayId,
  progress,
  onOpenDay,
}: {
  title: string;
  days: ProgramDay[];
  todaysDayId: string | null;
  progress: { done: number; planned: number | null };
  onOpenDay: (dayId: string) => void;
}) {
  const { t, locale } = useT();
  const { done, planned } = progress;
  const progressLabel = planned === null ? t.today.weekDone(done) : t.today.weekProgress(done, planned);

  return (
    <ListGroup header={title}>
      <ListRow
        primary={
          <span className="week-progress">
            {planned === null ? null : (
              <ProgressRing fraction={done / planned} size={36} stroke={5} label={progressLabel} />
            )}
            {/* The ring carries the label for screen readers; this is its visible twin. */}
            <span aria-hidden={planned === null ? undefined : true}>{progressLabel}</span>
          </span>
        }
      />
      {orderWeek(days).map((day) => (
        <ListRow
          key={day.id}
          primary={
            <span className="week-day">
              <span className="week-day__weekday">{day.dayOfWeek === null ? "—" : shortWeekday(day.dayOfWeek, locale)}</span>
              <span className="week-day__label">{day.label}</span>
            </span>
          }
          {...(day.id === todaysDayId ? { badge: t.today.badge } : {})}
          onClick={() => onOpenDay(day.id)}
          chevron
        />
      ))}
    </ListGroup>
  );
}
