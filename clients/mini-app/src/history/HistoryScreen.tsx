import { useEffect, useMemo, useState } from "react";
import type { components } from "../api/generated";
import { useSessionSummaries } from "../api/queries";
import { Badge } from "../ui/Badge";
import { EmptyState } from "../ui/EmptyState";
import { ErrorBanner } from "../ui/ErrorBanner";
import { ListGroup } from "../ui/ListGroup";
import { ListRow } from "../ui/ListRow";
import { Skeleton } from "../ui/Skeleton";
import { describeSession, formatDay, groupByMonth } from "./historyFormat";

type SessionSummary = components["schemas"]["SessionSummaryResponse"];

const PAGE_SIZE = 20;

export function HistoryScreen({ onOpenSession }: { onOpenSession: (sessionId: string) => void }) {
  const [page, setPage] = useState(1);
  // Pages are kept by number so "Load more" appends. Each page is its own query, so the cache
  // keeps them independently and going back to page 1 does not refetch.
  const [pages, setPages] = useState<Record<number, SessionSummary[]>>({});
  const query = useSessionSummaries(page);

  useEffect(() => {
    if (query.data === undefined) return;
    setPages((current) => ({ ...current, [page]: query.data }));
  }, [query.data, page]);

  const sessions = useMemo(
    () =>
      Object.keys(pages)
        .map(Number)
        .sort((a, b) => a - b)
        .flatMap((number) => pages[number] ?? []),
    [pages],
  );

  const header = (
    <header>
      <h1 className="large-title">History</h1>
    </header>
  );

  if (query.isError) {
    return (
      <div className="screen">
        {header}
        <ErrorBanner message="Could not load your history." onRetry={() => void query.refetch()} />
      </div>
    );
  }

  if (!query.isSuccess && sessions.length === 0) {
    return (
      <div className="screen">
        {header}
        <p className="visually-hidden" role="status">
          Loading history…
        </p>
        <Skeleton rows={5} />
      </div>
    );
  }

  const lastPage = pages[page] ?? [];
  const mightHaveMore = lastPage.length === PAGE_SIZE;

  return (
    <div className="screen">
      {header}

      {sessions.length === 0 ? (
        <EmptyState title="No workouts yet">
          <p>Finish a workout and it will show up here.</p>
        </EmptyState>
      ) : (
        <div className="history">
          {groupByMonth(sessions).map((group) => (
            <ListGroup key={group.month} header={group.month}>
              {group.sessions.map((session) => (
                <ListRow
                  key={session.id}
                  primary={formatDay(session.startedAt)}
                  secondary={describeSession(session)}
                  trailing={
                    session.status === "Completed" ? undefined : (
                      <Badge tone={session.status === "Abandoned" ? "neutral" : "accent"}>
                        {session.status === "InProgress" ? "In progress" : session.status}
                      </Badge>
                    )
                  }
                  onClick={() => onOpenSession(session.id)}
                  chevron
                />
              ))}
            </ListGroup>
          ))}
        </div>
      )}

      {!mightHaveMore ? null : (
        <button
          type="button"
          className="button button--tinted button--block history__more"
          disabled={query.isFetching}
          onClick={() => setPage((n) => n + 1)}
        >
          {query.isFetching ? "Loading…" : "Load more"}
        </button>
      )}
    </div>
  );
}
