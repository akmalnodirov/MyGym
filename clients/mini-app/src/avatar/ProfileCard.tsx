import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { components } from "../api/generated";
import { useRemoveAvatar } from "../api/mutations";
import { useT } from "../i18n/I18nProvider";
import { ErrorBanner } from "../ui/ErrorBanner";
import { Avatar } from "./Avatar";
import { loadPhoto } from "./loadPhoto";
import { usePickedPhoto } from "./PickedPhotoProvider";
import { useIsMounted } from "./useIsMounted";

type Profile = components["schemas"]["ProfileResponse"];

const AVATAR_SIZE_PX = 80;

/** The top of Profile: the photo, the name, and the photo's two actions. */
export function ProfileCard({ profile, onOpenCrop }: { profile: Profile; onOpenCrop: () => void }) {
  const { t } = useT();
  const remove = useRemoveAvatar();
  const { setPhoto } = usePickedPhoto();
  // Back on Profile, a photo picked earlier is done with, saved or discarded: let it go.
  useEffect(() => setPhoto(null), [setPhoto]);
  const input = useRef<HTMLInputElement>(null);
  const [cannotOpen, setCannotOpen] = useState(false);
  const isMounted = useIsMounted();
  // The profile may come from an older API without the field; that reads as no photo.
  const avatar = profile.avatar ?? null;

  const onPicked = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    // Cleared so that choosing the same file again still fires a change event.
    event.target.value = "";
    if (file === undefined) return;

    setCannotOpen(false);
    let photo;
    try {
      photo = await loadPhoto(file);
    } catch {
      if (isMounted()) setCannotOpen(true);
      return;
    }
    // The user may have switched tabs while a large photo decoded; the crop screen would undo that.
    if (!isMounted()) return;
    setPhoto(photo);
    onOpenCrop();
  };

  return (
    <section className="profile-card">
      <Avatar url={avatar?.url ?? null} firstName={profile.firstName} size={AVATAR_SIZE_PX} />
      <p className="profile-card__name">{profile.firstName}</p>
      {profile.username === null ? null : <p className="profile-card__username">@{profile.username}</p>}

      <div className="profile-card__actions">
        <button type="button" className="button button--plain" onClick={() => input.current?.click()}>
          {t.avatar.changePhoto}
        </button>
        {avatar?.source === "Uploaded" ? (
          <button
            type="button"
            className="button button--plain button--destructive"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            {t.avatar.remove}
          </button>
        ) : null}
      </div>

      <input
        ref={input}
        className="visually-hidden"
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => void onPicked(event)}
      />

      {cannotOpen ? <ErrorBanner message={t.avatar.cannotOpen} /> : null}
      {remove.isError ? <ErrorBanner message={t.avatar.removeFailed} /> : null}
    </section>
  );
}
