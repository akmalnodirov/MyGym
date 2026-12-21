/**
 * Sample photos for the development scenarios, drawn on a canvas when asked for, so no image file
 * is committed and nothing here reaches the production bundle.
 */

/** A landscape, wider than tall, so the crop screen has something to pan across. */
export function drawLandscape(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("No 2D canvas.");

  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#5B8DEF");
  sky.addColorStop(0.65, "#F6C28B");
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  context.fillStyle = "#FFE6A8";
  context.beginPath();
  context.arc(width * 0.62, height * 0.42, height * 0.12, 0, Math.PI * 2);
  context.fill();

  hill(context, width, height, 0.7, "#3E7C59", 0.9);
  hill(context, width, height, 0.8, "#2C5E43", 1.6);
  return canvas;
}

/** A head-and-shoulders portrait, the kind of photo people pick for a profile. */
export function drawPortrait(side: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("No 2D canvas.");

  const background = context.createLinearGradient(0, 0, side, side);
  background.addColorStop(0, "#7FB7A4");
  background.addColorStop(1, "#3D6F8E");
  context.fillStyle = background;
  context.fillRect(0, 0, side, side);

  context.fillStyle = "#F1D3B8";
  context.beginPath();
  context.arc(side / 2, side * 0.4, side * 0.2, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#24364A";
  context.beginPath();
  context.ellipse(side / 2, side * 1.02, side * 0.42, side * 0.4, 0, 0, Math.PI * 2);
  context.fill();
  return canvas;
}

export function toJpegBytes(canvas: HTMLCanvasElement): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob === null ? reject(new Error("Could not encode the sample.")) : resolve(blob.arrayBuffer())),
      "image/jpeg",
      0.85,
    ),
  );
}

function hill(context: CanvasRenderingContext2D, width: number, height: number, top: number, colour: string, waves: number): void {
  context.fillStyle = colour;
  context.beginPath();
  context.moveTo(0, height);
  for (let x = 0; x <= width; x += width / 40) {
    context.lineTo(x, height * top + Math.sin((x / width) * Math.PI * waves) * height * 0.06);
  }
  context.lineTo(width, height);
  context.closePath();
  context.fill();
}
