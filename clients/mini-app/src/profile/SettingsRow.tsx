import type { ReactNode } from "react";

/**
 * One iOS-settings row: the label on the left, its control on the right, and a server error under
 * both. The whole row is the <label>, so tapping anywhere focuses the control and the error stays
 * attached to the field it explains.
 */
export function SettingsRow({ label, error, children }: { label: string; error?: ReactNode; children: ReactNode }) {
  return (
    <li className="list-row">
      <label className="settings-row">
        <span className="settings-row__label">{label}</span>
        {children}
        {error === undefined || error === null ? null : <span className="settings-row__error">{error}</span>}
      </label>
    </li>
  );
}
