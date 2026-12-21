import { useEffect, useRef, useState } from "react";
import { Navigate } from "react-router";
import { useUploadAvatar } from "../api/mutations";
import { useT } from "../i18n/I18nProvider";
import { useMainButton } from "../telegram/useMainButton";
import { useTelegram } from "../telegram/TelegramProvider";
import { ErrorBanner } from "../ui/ErrorBanner";
import {
  initialCrop,
  minScale,
  panCrop,
  scaleToSlider,
  sliderToScale,
  sourceSquare,
  zoomCrop,
  type Crop,
  type Point,
  type Size,
} from "./cropGeometry";
import { encodeAvatar, type AvatarEncoder } from "./encodeAvatar";
import type { PickedPhoto } from "./loadPhoto";
import { usePickedPhoto } from "./PickedPhotoProvider";
import { useIsMounted } from "./useIsMounted";

/** The side of the square the circle sits in; it fits a 320 px-wide phone with the screen's padding. */
export const CROP_FRAME_PX = 280;
const SLIDER_STEP = 0.01;
// How much one notch of a mouse wheel zooms: about 10 % for the usual 100-pixel delta.
const WHEEL_ZOOM_PER_PIXEL = 0.001;

/** Move and scale the picked photo inside a circle, then Save it as the profile photo. */
export function CropScreen({ onDone, encode = encodeAvatar }: { onDone: () => void; encode?: AvatarEncoder }) {
  const { photo } = usePickedPhoto();
  // A reload here loses the photo, which lives only in memory: back to Profile to pick it again.
  if (photo === null) return <Navigate to="/profile" replace />;
  return <PhotoCropper photo={photo} onDone={onDone} encode={encode} />;
}

function PhotoCropper({ photo, onDone, encode }: { photo: PickedPhoto; onDone: () => void; encode: AvatarEncoder }) {
  const { t } = useT();
  const upload = useUploadAvatar();
  const [crop, setCrop] = useState<Crop>(() => initialCrop(photo, CROP_FRAME_PX));
  const [isSaving, setIsSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  // The Main button can fire twice before React re-renders with the progress state; a ref answers
  // the second tap synchronously.
  const savingRef = useRef(false);
  const isMounted = useIsMounted();

  useNoVerticalSwipes();
  const surface = useCropGestures(photo, setCrop);

  const onSave = async (): Promise<void> => {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    setSaveFailed(false);
    try {
      const jpeg = await encode(photo.source, sourceSquare(crop, CROP_FRAME_PX));
      await upload.mutateAsync(jpeg);
    } catch {
      savingRef.current = false;
      setIsSaving(false);
      setSaveFailed(true);
      return;
    }
    // After Back the upload can still land; it must not pull the user from wherever they went.
    if (isMounted()) onDone();
  };

  useMainButton({ text: t.avatar.save, onClick: () => void onSave(), loading: isSaving });

  const min = minScale(photo, CROP_FRAME_PX);
  const centre = { x: CROP_FRAME_PX / 2, y: CROP_FRAME_PX / 2 };

  return (
    <div className="screen crop">
      <h1 className="large-title">{t.avatar.cropTitle}</h1>

      <div
        ref={surface}
        className="crop__frame"
        data-testid="crop-surface"
        style={{ width: CROP_FRAME_PX, height: CROP_FRAME_PX }}
      >
        <img
          className="crop__image"
          src={photo.displayUrl}
          alt=""
          draggable={false}
          style={{
            width: photo.width * crop.scale,
            height: photo.height * crop.scale,
            transform: `translate3d(${crop.x}px, ${crop.y}px, 0)`,
          }}
        />
        <div className="crop__mask" aria-hidden="true" />
      </div>

      <input
        className="crop__zoom"
        type="range"
        aria-label={t.avatar.zoom}
        min={0}
        max={1}
        step={SLIDER_STEP}
        value={scaleToSlider(crop.scale, min)}
        onChange={(event) => {
          const scale = sliderToScale(Number(event.target.value), min);
          setCrop((current) => zoomCrop(current, scale, centre, photo, CROP_FRAME_PX));
        }}
      />

      {saveFailed ? <ErrorBanner message={t.avatar.uploadFailed} /> : null}
    </div>
  );
}

/** Telegram minimises the app on a downward swipe; on this screen a downward drag moves the photo. */
function useNoVerticalSwipes(): void {
  const runtime = useTelegram();
  useEffect(() => {
    runtime.setVerticalSwipesEnabled(false);
    return () => runtime.setVerticalSwipesEnabled(true);
  }, [runtime]);
}

/**
 * Drag with one finger or the mouse, pinch with two, and the wheel on a desktop. Listeners are
 * attached natively so the wheel's default scroll can be cancelled (React's wheel listener is
 * passive) and every pointer on the frame is tracked by id.
 */
function useCropGestures(image: Size, setCrop: (update: (crop: Crop) => Crop) => void) {
  const surface = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = surface.current;
    if (element === null) return undefined;
    const pointers = new Map<number, Point>();

    const local = (event: { clientX: number; clientY: number }): Point => {
      const box = element.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };

    const onDown = (event: PointerEvent): void => {
      // Keeps the gesture when a finger slides off the frame; missing in some test environments.
      element.setPointerCapture?.(event.pointerId);
      pointers.set(event.pointerId, local(event));
    };

    const onMove = (event: PointerEvent): void => {
      const previous = pointers.get(event.pointerId);
      if (previous === undefined) return;
      const next = local(event);
      const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
      pointers.set(event.pointerId, next);

      if (other === undefined) {
        setCrop((crop) => panCrop(crop, next.x - previous.x, next.y - previous.y, image, CROP_FRAME_PX));
        return;
      }
      setCrop((crop) => pinch(crop, { from: previous, to: next, anchor: other }, image));
    };

    const onUp = (event: PointerEvent): void => {
      pointers.delete(event.pointerId);
    };

    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();
      const focus = local(event);
      const factor = Math.exp(-event.deltaY * WHEEL_ZOOM_PER_PIXEL);
      setCrop((crop) => zoomCrop(crop, crop.scale * factor, focus, image, CROP_FRAME_PX));
    };

    element.addEventListener("pointerdown", onDown);
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("pointercancel", onUp);
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onUp);
      element.removeEventListener("wheel", onWheel);
    };
  }, [image, setCrop]);

  return surface;
}

/** One finger of a pinch moved from `from` to `to` while the other stayed at `anchor`. */
function pinch(crop: Crop, move: { from: Point; to: Point; anchor: Point }, image: Size): Crop {
  const before = distance(move.from, move.anchor);
  const after = distance(move.to, move.anchor);
  if (before === 0) return crop;

  const midBefore = midpoint(move.from, move.anchor);
  const midAfter = midpoint(move.to, move.anchor);
  const zoomed = zoomCrop(crop, crop.scale * (after / before), midBefore, image, CROP_FRAME_PX);
  return panCrop(zoomed, midAfter.x - midBefore.x, midAfter.y - midBefore.y, image, CROP_FRAME_PX);
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
