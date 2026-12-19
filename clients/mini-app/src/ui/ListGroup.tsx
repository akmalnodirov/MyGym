import type { ReactNode } from "react";

/** An inset grouped list: an optional caps header, the rows on one rounded surface, a footnote. */
export function ListGroup({
  header,
  footer,
  children,
}: {
  header?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="list-section">
      {header === undefined ? null : <h2 className="section-header">{header}</h2>}
      <ul className="list-group">{children}</ul>
      {footer === undefined ? null : <div className="list-footer">{footer}</div>}
    </section>
  );
}
