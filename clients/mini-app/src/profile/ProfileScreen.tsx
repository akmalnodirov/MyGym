import { useEffect, useRef, useState, type ReactNode } from "react";
import type { components } from "../api/generated";
import { useProfile } from "../api/queries";
import { useAppLanguageSaveFailed, useUpdateProfile } from "../api/mutations";
import { messageFor } from "../errors/codes";
import { useT } from "../i18n/I18nProvider";
import { LANGUAGE_NAMES } from "../i18n/languages";
import { useMainButton } from "../telegram/useMainButton";
import { ProfileCard } from "../avatar/ProfileCard";
import { ErrorBanner } from "../ui/ErrorBanner";
import { ListGroup } from "../ui/ListGroup";
import { ListRow } from "../ui/ListRow";
import { Spinner } from "../ui/Spinner";
import { useProfileDraft } from "./ProfileDraftProvider";
import { toDraft, type Draft } from "./profileDraft";
import { zoneLabel } from "./timeZoneOptions";
import { SettingsRow } from "./SettingsRow";

type WeightUnit = components["schemas"]["WeightUnit"];
type ExperienceLevel = components["schemas"]["ExperienceLevel"];

// Long enough to read, short enough not to linger over the next edit.
const SAVED_NOTICE_MS = 2_000;

const numberOrNull = (value: string): number | null => {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
};

export function ProfileScreen({
  onOpenLanguage,
  onOpenTimezone,
  onOpenCrop,
  photoSaved = false,
}: {
  onOpenLanguage: () => void;
  onOpenTimezone: () => void;
  onOpenCrop: () => void;
  /** Set when the crop screen just saved a photo, so Profile confirms it as it does its own save. */
  photoSaved?: boolean;
}) {
  const { t, locale } = useT();
  const profile = useProfile();
  const update = useUpdateProfile();
  const languageSaveFailed = useAppLanguageSaveFailed();
  const { draft, setDraft, reset } = useProfileDraft();
  const [showSaved, setShowSaved] = useState(photoSaved);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (photoSaved) savedTimer.current = setTimeout(() => setShowSaved(false), SAVED_NOTICE_MS);
    return () => {
      if (savedTimer.current !== null) clearTimeout(savedTimer.current);
    };
    // Mount only: the notice for a photo saved before this screen opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- photoSaved is read once, at mount.
  }, []);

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
        onSuccess: () => {
          reset();
          setShowSaved(true);
          if (savedTimer.current !== null) clearTimeout(savedTimer.current);
          savedTimer.current = setTimeout(() => setShowSaved(false), SAVED_NOTICE_MS);
        },
      },
    );
  };

  useMainButton({
    text: t.profile.save,
    onClick: onSave,
    visible: isDirty,
    loading: update.isPending,
  });

  const header = (
    <header className="profile__header">
      <h1 className="large-title">{t.profile.title}</h1>
      {showSaved && !isDirty ? (
        <p className="profile__saved" role="status">
          {t.profile.saved}
        </p>
      ) : null}
    </header>
  );

  if (profile.isError) {
    return (
      <div className="screen">
        {header}
        <ErrorBanner message={t.profile.loadFailed} onRetry={() => void profile.refetch()} />
      </div>
    );
  }

  if (draft === null || profile.data === undefined) {
    return (
      <div className="screen">
        {header}
        <Spinner label={t.profile.loading} />
      </div>
    );
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]): void =>
    setDraft((current) => ({ ...current, [key]: value }));

  // The banner sits above the form, out of view once the form is scrolled to the lower fields, so
  // a value the server rejected is also explained next to its own field.
  const fieldError = (code: string): ReactNode =>
    update.error?.errorCode === code ? <span className="field__error">{messageFor(code, t)}</span> : null;

  return (
    <div className="screen">
      {header}

      <ProfileCard profile={profile.data} onOpenCrop={onOpenCrop} />

      {update.error === null ? null : <ErrorBanner message={messageFor(update.error.errorCode, t)} />}
      {languageSaveFailed ? <ErrorBanner message={t.profile.languageNotSaved} /> : null}

      <ListGroup header={t.profile.settings}>
        <ListRow
          primary={t.profile.language}
          trailing={LANGUAGE_NAMES[locale]}
          onClick={onOpenLanguage}
          chevron
        />
        <ListRow
          primary={t.profile.timeZone}
          trailing={zoneLabel(draft.timeZoneId)}
          onClick={onOpenTimezone}
          chevron
        />
      </ListGroup>

      <ListGroup header={t.profile.units} footer={t.profile.unitsFooter}>
        <SettingsRow label={t.profile.weightUnit}>
          <select
            className="settings-row__control settings-row__select"
            value={draft.preferredUnit}
            onChange={(event) => set("preferredUnit", event.target.value as WeightUnit)}
          >
            <option value="Kilograms">{t.profile.kilograms}</option>
            <option value="Pounds">{t.profile.pounds}</option>
          </select>
        </SettingsRow>
        <SettingsRow label={t.profile.plateIncrement}>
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

      <ListGroup header={t.profile.body}>
        <SettingsRow label={t.profile.bodyweight}>
          <input
            className="settings-row__control"
            type="number"
            inputMode="decimal"
            step="0.1"
            value={draft.bodyweight}
            onChange={(event) => set("bodyweight", event.target.value)}
          />
        </SettingsRow>
        <SettingsRow label={t.profile.birthYear} error={fieldError("profile.birth_year_out_of_bounds")}>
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

      <ListGroup header={t.profile.training}>
        <SettingsRow label={t.profile.experience}>
          <select
            className="settings-row__control settings-row__select"
            value={draft.experienceLevel}
            onChange={(event) => set("experienceLevel", event.target.value as ExperienceLevel)}
          >
            <option value="Beginner">{t.profile.experienceLevel.Beginner}</option>
            <option value="Intermediate">{t.profile.experienceLevel.Intermediate}</option>
            <option value="Advanced">{t.profile.experienceLevel.Advanced}</option>
          </select>
        </SettingsRow>
        <SettingsRow label={t.profile.daysPerWeek} error={fieldError("profile.available_days_out_of_bounds")}>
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
        <SettingsRow label={t.profile.minutesPerSession} error={fieldError("profile.session_minutes_out_of_bounds")}>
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
    </div>
  );
}
