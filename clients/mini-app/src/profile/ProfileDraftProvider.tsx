import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useProfile } from "../api/queries";
import { toDraft, type Draft } from "./profileDraft";

interface ProfileDraftValue {
  /** The form's values: the athlete's unsaved edits, or the saved profile when there are none. */
  draft: Draft | null;
  setDraft: (update: (draft: Draft) => Draft) => void;
  /** Drops the edits, so the form shows the saved profile again. */
  reset: () => void;
}

const ProfileDraftContext = createContext<ProfileDraftValue | null>(null);

/**
 * Holds the Profile form above the router, so unsaved edits survive the Language and Timezone
 * pages and a switch to another tab. Until something is edited, the form simply shows the profile.
 */
export function ProfileDraftProvider({ children }: { children: ReactNode }) {
  const profile = useProfile();
  const [edits, setEdits] = useState<Draft | null>(null);
  const saved = profile.data;

  const setDraft = useCallback(
    (update: (draft: Draft) => Draft) =>
      setEdits((current) => {
        const base = current ?? (saved === undefined ? null : toDraft(saved));
        return base === null ? null : update(base);
      }),
    [saved],
  );
  const reset = useCallback(() => setEdits(null), []);

  const value = useMemo<ProfileDraftValue>(
    () => ({ draft: edits ?? (saved === undefined ? null : toDraft(saved)), setDraft, reset }),
    [edits, saved, setDraft, reset],
  );

  return <ProfileDraftContext.Provider value={value}>{children}</ProfileDraftContext.Provider>;
}

export function useProfileDraft(): ProfileDraftValue {
  const value = useContext(ProfileDraftContext);
  if (value === null) throw new Error("useProfileDraft must be used inside ProfileDraftProvider.");
  return value;
}
