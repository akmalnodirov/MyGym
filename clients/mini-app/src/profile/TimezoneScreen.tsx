import { useMemo, useState } from "react";
import { useT } from "../i18n/I18nProvider";
import { Icon } from "../ui/Icon";
import { ListGroup } from "../ui/ListGroup";
import { ListRow } from "../ui/ListRow";
import { Spinner } from "../ui/Spinner";
import { useProfileDraft } from "./ProfileDraftProvider";
import { formatOffset, listTimeZones, matchesZone, suggestedZone, zoneLabel } from "./timeZoneOptions";

interface ZoneOption {
  zone: string;
  offset: string;
}

/**
 * Every standard zone, searchable, with the phone's own zone suggested first. A pick goes into the
 * Profile draft and the page goes back: Profile's Save is the one way the profile is saved.
 */
export function TimezoneScreen({ onChosen }: { onChosen: () => void }) {
  const { t } = useT();
  const { draft, setDraft } = useProfileDraft();
  const [query, setQuery] = useState("");
  const current = draft?.timeZoneId ?? null;

  // About 420 zones; the offsets are worked out once per visit, not on every keystroke.
  const options = useMemo<ZoneOption[]>(() => {
    if (current === null) return [];
    const now = new Date();
    return listTimeZones(current).map((zone) => ({ zone, offset: formatOffset(zone, now) }));
  }, [current]);

  if (current === null) {
    return (
      <div className="screen">
        <Spinner label={t.profile.loading} />
      </div>
    );
  }

  const suggestion = suggestedZone(current);
  const matching = (option: ZoneOption) => matchesZone(option.zone, option.offset, query);
  const suggested = suggestion === null ? [] : [{ zone: suggestion, offset: formatOffset(suggestion, new Date()) }].filter(matching);
  const all = options.filter(matching);

  const pick = (zone: string): void => {
    setDraft((draftNow) => ({ ...draftNow, timeZoneId: zone }));
    onChosen();
  };

  const row = (option: ZoneOption) => (
    <ListRow
      key={option.zone}
      primary={zoneLabel(option.zone)}
      trailing={
        <span className="zone-row__trailing">
          {option.offset}
          {option.zone === current ? (
            <span className="zone-row__check">
              <Icon name="check" size={20} />
            </span>
          ) : null}
        </span>
      }
      isCurrent={option.zone === current}
      onClick={() => pick(option.zone)}
    />
  );

  return (
    <div className="screen">
      <header>
        <h1 className="title">{t.profile.timeZone}</h1>
        <input
          type="search"
          className="zone-search"
          placeholder={t.timezone.search}
          aria-label={t.timezone.search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </header>

      {suggested.length === 0 ? null : <ListGroup header={t.timezone.suggested}>{suggested.map(row)}</ListGroup>}

      {all.length === 0 ? (
        <p className="subhead">{t.timezone.noMatches}</p>
      ) : (
        <ListGroup header={t.timezone.all}>{all.map(row)}</ListGroup>
      )}
    </div>
  );
}
