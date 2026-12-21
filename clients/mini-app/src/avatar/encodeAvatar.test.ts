import { afterEach, expect, test, vi } from "vitest";
import { encodeAvatar } from "./encodeAvatar";

const KB = 1024;

function stubCanvas(sizes: number[]): number[] {
  const qualities: number[] = [];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: vi.fn(),
    imageSmoothingQuality: "low",
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function toBlob(callback, _type, quality) {
    qualities.push(quality ?? -1);
    const size = sizes[qualities.length - 1] ?? 0;
    callback(new Blob([new Uint8Array(size)], { type: "image/jpeg" }));
  });
  return qualities;
}

afterEach(() => {
  vi.restoreAllMocks();
});

test("lowers the quality until the photo fits in 100 KB", async () => {
  const qualities = stubCanvas([150 * KB, 120 * KB, 90 * KB]);

  const blob = await encodeAvatar(document.createElement("canvas"), { sx: 0, sy: 0, size: 512 });

  expect(blob.size).toBe(90 * KB);
  expect(qualities).toEqual([0.85, 0.7, 0.5]);
});

test("stops at the first quality that fits", async () => {
  const qualities = stubCanvas([30 * KB]);

  await encodeAvatar(document.createElement("canvas"), { sx: 0, sy: 0, size: 512 });

  expect(qualities).toEqual([0.85]);
});

test("gives up when even the lowest quality is too large", async () => {
  stubCanvas([200 * KB, 180 * KB, 150 * KB]);

  await expect(encodeAvatar(document.createElement("canvas"), { sx: 0, sy: 0, size: 512 })).rejects.toThrow();
});
