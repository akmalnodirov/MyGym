import { ProgressRing } from "../ui/ProgressRing";
import { Icon } from "../ui/Icon";
import { formatRemaining, useRestTimer } from "./RestTimerProvider";

/**
 * The floating rest countdown. Rendered only while a timer is running, and always dismissable: it
 * is advisory, and must never stand between the athlete and the next set.
 */
export function RestTimerPill() {
  const { remainingMs, totalMs, label, dismiss } = useRestTimer();

  if (remainingMs === null || totalMs === null) return null;

  const remainingFraction = totalMs === 0 ? 0 : remainingMs / totalMs;
  const done = remainingMs === 0;

  return (
    <div className={`rest-pill${done ? " rest-pill--done" : ""}`} role="status" aria-live="off">
      <ProgressRing fraction={remainingFraction} size={36} stroke={4} label="Rest time remaining" />
      <span className="rest-pill__text">
        <span className="rest-pill__label">{done ? "Rest done" : `Rest ${formatRemaining(remainingMs)}`}</span>
        {label === null ? null : <span className="rest-pill__exercise">{label}</span>}
      </span>
      <button type="button" className="rest-pill__dismiss" aria-label="Dismiss rest timer" onClick={dismiss}>
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}
