import { Component, type ErrorInfo, type ReactNode } from "react";
import { useT } from "./i18n/I18nProvider";

interface State {
  error: Error | null;
}

/**
 * Catches a render error so one broken screen cannot blank the whole app mid-workout.
 *
 * A class component because this is the only thing React has no hook for. Reload rather than
 * "dismiss": by the time a render has thrown, the component tree's state is not trustworthy, and
 * a fresh launch re-exchanges initData and refetches everything anyway.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // The console is the only sink there is: the backend has no client-error endpoint, and
    // inventing one here would be guessing at a contract. Recorded as a known gap.
    console.error("Unhandled render error", error, info.componentStack);
  }

  override render(): ReactNode {
    if (this.state.error === null) return this.props.children;

    return (
      <div className="screen screen--centred" role="alert">
        <div className="launch-card">
          <ErrorScreenText />
        </div>
      </div>
    );
  }
}

/** A function component, because the boundary is a class and the catalogue comes from a hook. */
function ErrorScreenText() {
  const { t } = useT();
  return (
    <>
      <p className="launch-card__name">{t.errorScreen.title}</p>
      <p className="launch-card__message">{t.errorScreen.body}</p>
      <button type="button" className="button button--filled button--block" onClick={() => window.location.reload()}>
        {t.common.reload}
      </button>
    </>
  );
}
