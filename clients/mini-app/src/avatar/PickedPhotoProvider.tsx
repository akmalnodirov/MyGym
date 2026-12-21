import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { PickedPhoto } from "./loadPhoto";

interface PickedPhotoValue {
  photo: PickedPhoto | null;
  setPhoto: (photo: PickedPhoto | null) => void;
}

const PickedPhotoContext = createContext<PickedPhotoValue | null>(null);

/**
 * Hands the photo picked on Profile to the crop screen. It is held in memory only: a reload on the
 * crop screen finds nothing and goes back to Profile.
 */
export function PickedPhotoProvider({
  children,
  initialPhoto = null,
}: {
  children: ReactNode;
  initialPhoto?: PickedPhoto | null;
}) {
  const [photo, setPhotoState] = useState<PickedPhoto | null>(initialPhoto);
  const current = useRef<PickedPhoto | null>(initialPhoto);

  const setPhoto = useCallback((next: PickedPhoto | null) => {
    const previous = current.current;
    if (previous !== null && previous.displayUrl !== next?.displayUrl && previous.displayUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previous.displayUrl);
    }
    current.current = next;
    setPhotoState(next);
  }, []);

  const value = useMemo(() => ({ photo, setPhoto }), [photo, setPhoto]);
  return <PickedPhotoContext.Provider value={value}>{children}</PickedPhotoContext.Provider>;
}

export function usePickedPhoto(): PickedPhotoValue {
  const value = useContext(PickedPhotoContext);
  if (value === null) throw new Error("usePickedPhoto must be used inside a PickedPhotoProvider.");
  return value;
}
