import { ProgressRing } from "../ui/ProgressRing";
import { Icon } from "../ui/Icon";
import { formatRemaining, useRestTimer } from "./RestTimerProvider";
import { useT } from "../i18n/I18nProvider";

/**
 * The floating rest countdown. Rendered only while a timer is running, and always dismissable: it
 * is advisory, and must never stand between the athlete and the next set.
 */
export function RestTimerPill() {
  const { remainingMs, totalMs, label, dismiss } = useRestTimer();
  const { t } = useT();
  const restText = t.session.restTimer;

  if (remainingMs === null || totalMs === null) return null;

  const remainingFraction = totalMs === 0 ? 0 : remainingMs / totalMs;
  const done = remainingMs === 0;

  return (
    <div className={`rest-pill${done ? " rest-pill--done" : ""}`} role="status" aria-live="off">
      <ProgressRing fraction={remainingFraction} size={36} stroke={4} label={restText.remaining} />
      <span className="rest-pill__text">
        <span className="rest-pill__label">{done ? restText.done : restText.running(formatRemaining(remainingMs))}</span>
        {label === null ? null : <span className="rest-pill__exercise">{label}</span>}
      </span>
      <button type="button" className="rest-pill__dismiss" aria-label={restText.dismiss} onClick={dismiss}>
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}
