export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="spinner" role="status" aria-live="polite">
      <span className="spinner__indicator" aria-hidden="true" />
      <span className="spinner__label">{label}…</span>
    </div>
  );
}
