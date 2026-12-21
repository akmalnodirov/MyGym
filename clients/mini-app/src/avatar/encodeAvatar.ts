/** The part of the photo the crop frame shows, in photo pixels. */
export interface SourceSquare {
  sx: number;
  sy: number;
  size: number;
}

export type AvatarEncoder = (source: CanvasImageSource, square: SourceSquare) => Promise<Blob>;

/** What the server stores: a 256 × 256 baseline JPEG of at most 100 KB. */
export const AVATAR_SIDE_PX = 256;
export const AVATAR_MAX_BYTES = 102_400;
/** JPEG has no transparency: without a background a transparent PNG's comes out black. */
export const JPEG_BACKGROUND = "#ffffff";
// Tried in order. A 256 px photo is usually 20–40 KB at 0.85; the lower steps are for noisy ones.
const JPEG_QUALITIES = [0.85, 0.7, 0.5] as const;

/**
 * Draws the cropped square at 256 × 256 and encodes it as JPEG, lowering the quality until it fits.
 * Drawing to a fresh canvas also drops everything the original file carried: EXIF, GPS, thumbnails.
 */
export const encodeAvatar: AvatarEncoder = async (source, square) => {
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIDE_PX;
  canvas.height = AVATAR_SIDE_PX;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("No 2D canvas.");

  context.imageSmoothingQuality = "high";
  context.fillStyle = JPEG_BACKGROUND;
  context.fillRect(0, 0, AVATAR_SIDE_PX, AVATAR_SIDE_PX);
  context.drawImage(source, square.sx, square.sy, square.size, square.size, 0, 0, AVATAR_SIDE_PX, AVATAR_SIDE_PX);

  for (const quality of JPEG_QUALITIES) {
    const blob = await toJpeg(canvas, quality);
    if (blob.size <= AVATAR_MAX_BYTES) return blob;
  }
  throw new Error(`The photo is over ${AVATAR_MAX_BYTES} bytes even at the lowest quality.`);
};

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob === null ? reject(new Error("The photo could not be encoded.")) : resolve(blob)),
      "image/jpeg",
      quality,
    ),
  );
}
