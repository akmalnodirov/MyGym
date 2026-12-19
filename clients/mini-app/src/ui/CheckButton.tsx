import { Icon } from "./Icon";

export type CheckState = "pending" | "saving" | "logged" | "failed";

interface CheckButtonProps {
  state: CheckState;
  label: string;
  onClick?: () => void;
}

/**
 * The one-tap control that logs a set.
 *
 * Only pending and failed sets are buttons. A saving or logged set is shown, not offered, so a
 * second tap cannot send the same set twice.
 */
export function CheckButton({ state, label, onClick }: CheckButtonProps) {
  if (state === "saving" || state === "logged") {
    return (
      <span className={`check-button check-button--${state}`} role="img" aria-label={label}>
        {state === "logged" ? <Icon name="check" size={22} /> : <span className="check-button__arc" />}
      </span>
    );
  }

  return (
    <button type="button" className={`check-button check-button--${state}`} aria-label={label} onClick={onClick}>
      {state === "failed" ? <span className="check-button__retry">Retry</span> : null}
    </button>
  );
}
