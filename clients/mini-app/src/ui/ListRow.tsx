import type { ReactNode } from "react";
import { Badge } from "./Badge";
import { Icon } from "./Icon";

interface ListRowProps {
  primary: ReactNode;
  secondary?: ReactNode;
  trailing?: ReactNode;
  badge?: string;
  onClick?: () => void;
  chevron?: boolean;
  /** Marks the chosen row of a pick-one list, for screen readers; the caller shows the check. */
  isCurrent?: boolean;
}

/** One row of a ListGroup. It is a button only when tapping it does something. */
export function ListRow({ primary, secondary, trailing, badge, onClick, chevron, isCurrent }: ListRowProps) {
  const content = (
    <>
      <span className="list-row__text">
        <span className="list-row__primary">{primary}</span>
        {secondary === undefined ? null : <span className="list-row__secondary">{secondary}</span>}
      </span>
      {badge === undefined ? null : <Badge>{badge}</Badge>}
      {trailing === undefined ? null : <span className="list-row__trailing">{trailing}</span>}
      {chevron === true ? (
        <span className="list-row__chevron">
          <Icon name="chevron" size={18} />
        </span>
      ) : null}
    </>
  );

  return (
    <li className="list-row">
      {onClick === undefined ? (
        <div className="list-row__body">{content}</div>
      ) : (
        <button
          type="button"
          className="list-row__body list-row__body--button"
          onClick={onClick}
          aria-current={isCurrent === true ? "true" : undefined}
        >
          {content}
        </button>
      )}
    </li>
  );
}
