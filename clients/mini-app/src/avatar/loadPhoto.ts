import { JPEG_BACKGROUND } from "./encodeAvatar";

/** A photo picked on the phone, decoded and ready to crop. */
export interface PickedPhoto {
  /** What the encoder draws from: the decoded image, or a smaller copy of a very large one. */
  source: CanvasImageSource;
  width: number;
  height: number;
  /** What the crop screen shows. An object URL, revoked when the photo is let go. */
  displayUrl: string;
}

/**
 * The longest side kept for cropping. A 48-megapixel phone photo decoded at full size costs about
 * 190 MB as a bitmap, enough to crash a low-end Android WebView; 2048 px is still eight times the
 * 256 px the avatar ends up as, however far the user zooms (at most 4×).
 */
export const MAX_SOURCE_SIDE_PX = 2048;
const DOWNSIZED_QUALITY = 0.92;

/** Decodes the picked file. Rejects when the WebView cannot (HEIC on many Android phones). */
export async function loadPhoto(file: File): Promise<PickedPhoto> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;

  try {
    await image.decode();
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }

  const { naturalWidth: width, naturalHeight: height } = image;
  if (width === 0 || height === 0) {
    URL.revokeObjectURL(url);
    throw new Error("The photo has no size.");
  }

  const longest = Math.max(width, height);
  if (longest <= MAX_SOURCE_SIDE_PX) return { source: image, width, height, displayUrl: url };

  try {
    return await downsize(image, MAX_SOURCE_SIDE_PX / longest);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function downsize(image: HTMLImageElement, scale: number): Promise<PickedPhoto> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("No 2D canvas.");
  // The copy is shown as a JPEG, which would turn transparent pixels black.
  context.fillStyle = JPEG_BACKGROUND;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", DOWNSIZED_QUALITY));
  if (blob === null) throw new Error("The photo could not be resized.");

  return { source: canvas, width: canvas.width, height: canvas.height, displayUrl: URL.createObjectURL(blob) };
}
