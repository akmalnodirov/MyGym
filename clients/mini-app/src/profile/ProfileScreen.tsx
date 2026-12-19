import { useEffect, useRef, useState, type ReactNode } from "react";
import type { components } from "../api/generated";
import { useProfile } from "../api/queries";
import { useUpdateProfile } from "../api/mutations";
import { messageForCode } from "../errors/codes";
import { useMainButton } from "../telegram/useMainButton";
import { ErrorBanner } from "../ui/ErrorBanner";
import { ListGroup } from "../ui/ListGroup";
import { Spinner } from "../ui/Spinner";
import { SettingsRow } from "./SettingsRow";

type Profile = components["schemas"]["ProfileResponse"];
type WeightUnit = components["schemas"]["WeightUnit"];
type ExperienceLevel = components["schemas"]["ExperienceLevel"];

interface Draft {
  birthYear: string;
  bodyweight: string;
  preferredUnit: WeightUnit;
  loadingIncrement: string;
  experienceLevel: ExperienceLevel;
  availableDaysPerWeek: string;
  sessionMinutes: string;
  timeZoneId: string;
}

function toDraft(profile: Profile): Draft {
  return {
    birthYear: profile.birthYear === null ? "" : String(profile.birthYear),
    bodyweight: profile.bodyweight === null ? "" : String(profile.bodyweight),
    preferredUnit: profile.preferredUnit,
    loadingIncrement: String(profile.loadingIncrement),
    experienceLevel: profile.experienceLevel,
    availableDaysPerWeek:
      profile.availableDaysPerWeek === null ? "" : String(profile.availableDaysPerWeek),
    sessionMinutes: profile.sessionMinutes === null ? "" : String(profile.sessionMinutes),
    timeZoneId: profile.timeZoneId,
  };
}

// Long enough to read, short enough not to linger over the next edit.
const SAVED_NOTICE_MS = 2_000;

const numberOrNull = (value: string): number | null => {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
};

export function ProfileScreen() {
  const profile = useProfile();
  const update = useUpdateProfile();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [showSaved, setShowSaved] = useState(false);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (profile.data !== undefined && draft === null) setDraft(toDraft(profile.data));
  }, [profile.data, draft]);

  useEffect(
    () => () => {
      if (savedTimer.current !== null) clearTimeout(savedTimer.current);
    },
    [],
  );

  // Compared as drafts, so typing a value and then typing the original back counts as unchanged.
  const isDirty =
    draft !== null && profile.data !== undefined && JSON.stringify(draft) !== JSON.stringify(toDraft(profile.data));

  const onSave = (): void => {
    if (draft === null) return;
    // PATCH /api/me is a full replace on this API, so every field goes every time. Sending only
    // what changed would clear the rest.
    update.mutate(
      {
        birthYear: numberOrNull(draft.birthYear),
        bodyweight: numberOrNull(draft.bodyweight),
        preferredUnit: draft.preferredUnit,
        loadingIncrement: numberOrNull(draft.loadingIncrement) ?? 2.5,
        experienceLevel: draft.experienceLevel,
        availableDaysPerWeek: numberOrNull(draft.availableDaysPerWeek),
        sessionMinutes: numberOrNull(draft.sessionMinutes),
        timeZoneId: draft.timeZoneId,
      },
      {
        // Profile is a tab, so a save confirms in place rather than leaving.
        onSuccess: (saved) => {
          setDraft(toDraft(saved));
          setShowSaved(true);
          if (savedTimer.current !== null) clearTimeout(savedTimer.current);
          savedTimer.current = setTimeout(() => setShowSaved(false), SAVED_NOTICE_MS);
        },
      },
    );
  };

  useMainButton({
    text: "Save",
    onClick: onSave,
    visible: isDirty,
    loading: update.isPending,
  });

  const header = (
    <header className="profile__header">
      <h1 className="large-title">Profile</h1>
      {showSaved && !isDirty ? (
        <p className="profile__saved" role="status">
          Saved
        </p>
      ) : null}
    </header>
  );

  if (profile.isError) {
    return (
      <div className="screen">
        {header}
        <ErrorBanner message="Could not load your profile." onRetry={() => void profile.refetch()} />
      </div>
    );
  }

  if (draft === null) {
    return (
      <div className="screen">
        {header}
        <Spinner label="Loading profile" />
      </div>
    );
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]): void => setDraft({ ...draft, [key]: value });

  // The banner sits above the form, out of view once the form is scrolled to the lower fields, so
  // a value the server rejected is also explained next to its own field.
  const fieldError = (code: string): ReactNode =>
    update.error?.errorCode === code ? <span className="field__error">{messageForCode(code)}</span> : null;

  return (
    <div className="screen">
      {header}

      {update.error === null ? null : <ErrorBanner message={messageForCode(update.error.errorCode)} />}

      <ListGroup header="Units" footer="The plate increment is the smallest change you can actually load.">
        <SettingsRow label="Weight unit">
          <select
            className="settings-row__control settings-row__select"
            value={draft.preferredUnit}
            onChange={(event) => set("preferredUnit", event.target.value as WeightUnit)}
          >
            <option value="Kilograms">Kilograms</option>
            <option value="Pounds">Pounds</option>
          </select>
        </SettingsRow>
        <SettingsRow label="Plate increment">
          <input
            className="settings-row__control"
            type="number"
            inputMode="decimal"
            step="0.5"
            min="0.5"
            value={draft.loadingIncrement}
            onChange={(event) => set("loadingIncrement", event.target.value)}
          />
        </SettingsRow>
      </ListGroup>

      <ListGroup header="Body">
        <SettingsRow label="Bodyweight">
          <input
            className="settings-row__control"
            type="number"
            inputMode="decimal"
            step="0.1"
            value={draft.bodyweight}
            onChange={(event) => set("bodyweight", event.target.value)}
          />
        </SettingsRow>
        <SettingsRow label="Birth year" error={fieldError("profile.birth_year_out_of_bounds")}>
          <input
            className="settings-row__control"
            type="number"
            inputMode="numeric"
            min="1920"
            max="2020"
            value={draft.birthYear}
            onChange={(event) => set("birthYear", event.target.value)}
          />
        </SettingsRow>
      </ListGroup>

      <ListGroup header="Training">
        <SettingsRow label="Experience">
          <select
            className="settings-row__control settings-row__select"
            value={draft.experienceLevel}
            onChange={(event) => set("experienceLevel", event.target.value as ExperienceLevel)}
          >
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
        </SettingsRow>
        <SettingsRow label="Training days per week" error={fieldError("profile.available_days_out_of_bounds")}>
          <input
            className="settings-row__control"
            type="number"
            inputMode="numeric"
            min="1"
            max="7"
            value={draft.availableDaysPerWeek}
            onChange={(event) => set("availableDaysPerWeek", event.target.value)}
          />
        </SettingsRow>
        <SettingsRow label="Minutes per session" error={fieldError("profile.session_minutes_out_of_bounds")}>
          <input
            className="settings-row__control"
            type="number"
            inputMode="numeric"
            min="20"
            max="240"
            value={draft.sessionMinutes}
            onChange={(event) => set("sessionMinutes", event.target.value)}
          />
        </SettingsRow>
      </ListGroup>

      <ListGroup header="Region">
        <SettingsRow label="Time zone" error={fieldError("profile.time_zone_unknown")}>
          <input
            className="settings-row__control settings-row__control--wide"
            value={draft.timeZoneId}
            onChange={(event) => set("timeZoneId", event.target.value)}
          />
        </SettingsRow>
      </ListGroup>
    </div>
  );
}
