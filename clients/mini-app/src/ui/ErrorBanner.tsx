import { useT } from "../i18n/I18nProvider";

export function ErrorBanner({
  message,
  onRetry,
  retryLabel,
}: {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  const { t } = useT();
  return (
    <div className="banner banner--error" role="alert">
      <p className="banner__message">{message}</p>
      {onRetry === undefined ? null : (
        <button type="button" className="button button--tinted" onClick={onRetry}>
          {retryLabel ?? t.common.tryAgain}
        </button>
      )}
    </div>
  );
}
