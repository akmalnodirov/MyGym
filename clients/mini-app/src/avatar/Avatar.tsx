import { useState } from "react";
import { useT } from "../i18n/I18nProvider";
import { initialsOf } from "./initials";

/**
 * A round profile photo, or the first name's initial when there is no photo or it fails to load:
 * a Telegram link can stop working, and the phone can be offline. Never a broken-image icon.
 */
export function Avatar({ url, firstName, size }: { url: string | null; firstName: string; size: number }) {
  const { t, locale } = useT();
  // Remembers which address failed, so a new address (a new upload) is tried again.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const style = { width: size, height: size, fontSize: size * 0.42 };

  if (url !== null && url !== failedUrl) {
    return (
      <img
        className="avatar"
        src={url}
        alt={t.avatar.photoLabel}
        width={size}
        height={size}
        style={style}
        onError={() => setFailedUrl(url)}
      />
    );
  }

  return (
    <span className="avatar avatar--initials" style={style} aria-hidden="true">
      {initialsOf(firstName, locale)}
    </span>
  );
}
