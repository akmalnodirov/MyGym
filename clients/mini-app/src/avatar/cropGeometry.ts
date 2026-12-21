/**
 * The crop screen's maths, kept pure so it can be tested without a browser.
 *
 * Coordinates are in the crop frame: a square of side `frame` CSS pixels around the circle. A crop
 * places the photo's top-left corner at (`x`, `y`) and draws it at `scale` CSS pixels per photo
 * pixel. The one invariant every function keeps: the photo covers the whole frame.
 */

export interface Size {
  width: number;
  height: number;
}

export interface Crop {
  scale: number;
  x: number;
  y: number;
}

export interface Point {
  x: number;
  y: number;
}

/** How far past "just covers the circle" the user may zoom in. */
export const MAX_ZOOM = 4;

/** The scale at which the photo's shorter side exactly spans the frame. */
export function minScale(image: Size, frame: number): number {
  return frame / Math.min(image.width, image.height);
}

/** The photo centred at the smallest zoom. */
export function initialCrop(image: Size, frame: number): Crop {
  const scale = minScale(image, frame);
  return { scale, x: (frame - image.width * scale) / 2, y: (frame - image.height * scale) / 2 };
}

/** Brings a crop back within the zoom limits and back over the whole frame. */
export function clampCrop(crop: Crop, image: Size, frame: number): Crop {
  const min = minScale(image, frame);
  const scale = clamp(crop.scale, min, min * MAX_ZOOM);
  return {
    scale,
    x: clamp(crop.x, frame - image.width * scale, 0),
    y: clamp(crop.y, frame - image.height * scale, 0),
  };
}

/** Moves the photo by a drag of (`dx`, `dy`), stopping at its edges. */
export function panCrop(crop: Crop, dx: number, dy: number, image: Size, frame: number): Crop {
  return clampCrop({ ...crop, x: crop.x + dx, y: crop.y + dy }, image, frame);
}

/** Zooms to `nextScale` about `focus`, the point between the fingers, which stays where it is. */
export function zoomCrop(crop: Crop, nextScale: number, focus: Point, image: Size, frame: number): Crop {
  const min = minScale(image, frame);
  const scale = clamp(nextScale, min, min * MAX_ZOOM);
  const ratio = scale / crop.scale;
  return clampCrop(
    { scale, x: focus.x - (focus.x - crop.x) * ratio, y: focus.y - (focus.y - crop.y) * ratio },
    image,
    frame,
  );
}

/** The slider runs 0–1 on a logarithmic scale, so each step zooms by the same factor. */
export function sliderToScale(value: number, min: number): number {
  return min * MAX_ZOOM ** clamp(value, 0, 1);
}

export function scaleToSlider(scale: number, min: number): number {
  return clamp(Math.log(scale / min) / Math.log(MAX_ZOOM), 0, 1);
}

/** The square of the photo, in photo pixels, that the frame shows: what the avatar is made from. */
export function sourceSquare(crop: Crop, frame: number): { sx: number; sy: number; size: number } {
  return { sx: -crop.x / crop.scale, sy: -crop.y / crop.scale, size: frame / crop.scale };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
