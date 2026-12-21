import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { loadPhoto, MAX_SOURCE_SIDE_PX } from "./loadPhoto";

let drawing: string[];

function stubDecodedImage(width: number, height: number): void {
  vi.spyOn(HTMLImageElement.prototype, "decode").mockResolvedValue(undefined);
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(width);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(height);
}

beforeEach(() => {
  // jsdom decodes no images and has no decode(); the tests say what each decode returns.
  Object.defineProperty(HTMLImageElement.prototype, "decode", { configurable: true, writable: true, value: vi.fn() });
  drawing = [];
  const context = {
    fillStyle: "",
    fillRect: (x: number, y: number, w: number, h: number) => drawing.push(`fill ${context.fillStyle} ${x},${y},${w},${h}`),
    drawImage: (_image: unknown, x: number, y: number, w: number, h: number) => drawing.push(`draw ${x},${y},${w},${h}`),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => callback(new Blob(["x"])));
  URL.createObjectURL = vi.fn(() => "blob:sample");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const file = () => new File([new Uint8Array([1])], "photo.png", { type: "image/png" });

test("keeps a photo that is already small enough as it is", async () => {
  stubDecodedImage(1200, 900);

  const photo = await loadPhoto(file());

  expect(photo).toMatchObject({ width: 1200, height: 900 });
  expect(drawing).toEqual([]);
});

test("shrinks a very large photo to 2048 px on its longest side, on white", async () => {
  stubDecodedImage(8000, 6000);

  const photo = await loadPhoto(file());

  expect(MAX_SOURCE_SIDE_PX).toBe(2048);
  expect(photo).toMatchObject({ width: 2048, height: 1536 });
  // White first: the copy is shown as a JPEG, which would turn transparent pixels black.
  expect(drawing).toEqual(["fill #ffffff 0,0,2048,1536", "draw 0,0,2048,1536"]);
});

test("rejects a file the browser cannot decode", async () => {
  vi.spyOn(HTMLImageElement.prototype, "decode").mockRejectedValue(new Error("EncodingError"));

  await expect(loadPhoto(file())).rejects.toThrow();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:sample");
});
