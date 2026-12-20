import { useT } from "../i18n/I18nProvider";

export function Spinner({ label }: { label?: string }) {
  const { t } = useT();
  return (
    <div className="spinner" role="status" aria-live="polite">
      <span className="spinner__indicator" aria-hidden="true" />
      <span className="spinner__label">{label ?? t.common.loading}…</span>
    </div>
  );
}
