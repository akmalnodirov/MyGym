/** Placeholder rows shown while a list loads; screen readers hear the status beside it instead. */
export function Skeleton({ rows }: { rows: number }) {
  return (
    <div className="skeleton" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        // The rows are identical and never reorder, so the index is a stable key here.
        <div key={index} className="skeleton__row">
          <span className="skeleton__line skeleton__line--primary" />
          <span className="skeleton__line skeleton__line--secondary" />
        </div>
      ))}
    </div>
  );
}
