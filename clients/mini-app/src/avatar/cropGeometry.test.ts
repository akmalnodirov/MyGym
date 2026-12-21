import { describe, expect, test } from "vitest";
import {
  MAX_ZOOM,
  clampCrop,
  initialCrop,
  minScale,
  panCrop,
  scaleToSlider,
  sliderToScale,
  sourceSquare,
  zoomCrop,
  type Crop,
  type Size,
} from "./cropGeometry";

const FRAME = 300;
const EPSILON = 1e-9;

function coversFrame(crop: Crop, image: Size): boolean {
  return (
    crop.x <= EPSILON &&
    crop.y <= EPSILON &&
    crop.x + image.width * crop.scale >= FRAME - EPSILON &&
    crop.y + image.height * crop.scale >= FRAME - EPSILON
  );
}

describe("crop geometry", () => {
  test("starts centred at the smallest zoom", () => {
    const image = { width: 4000, height: 3000 };

    const crop = initialCrop(image, FRAME);

    expect(crop.scale).toBeCloseTo(0.1);
    expect(crop.x).toBeCloseTo(-50);
    expect(crop.y).toBeCloseTo(0);
  });

  test("covers the circle for a panorama", () => {
    const image = { width: 4000, height: 500 };
    expect(minScale(image, FRAME)).toBeCloseTo(0.6);

    let crop = initialCrop(image, FRAME);
    for (const [dx, dy] of [[5000, 0], [-99999, 40], [0, -300], [123, 77]] as const) {
      crop = panCrop(crop, dx, dy, image, FRAME);
      expect(coversFrame(crop, image)).toBe(true);
    }
  });

  test("zoom never goes below cover or above 4×", () => {
    const image = { width: 1000, height: 2000 };
    const min = minScale(image, FRAME);
    const crop = initialCrop(image, FRAME);

    expect(zoomCrop(crop, min / 10, { x: 150, y: 150 }, image, FRAME).scale).toBeCloseTo(min);
    expect(zoomCrop(crop, min * 100, { x: 150, y: 150 }, image, FRAME).scale).toBeCloseTo(min * MAX_ZOOM);
  });

  test("pinch keeps the point under the fingers fixed", () => {
    const image = { width: 2000, height: 2000 };
    const crop = initialCrop(image, FRAME);
    const focus = { x: 100, y: 200 };
    const imagePointUnderFocus = { x: (focus.x - crop.x) / crop.scale, y: (focus.y - crop.y) / crop.scale };

    const zoomed = zoomCrop(crop, crop.scale * 2, focus, image, FRAME);

    expect((focus.x - zoomed.x) / zoomed.scale).toBeCloseTo(imagePointUnderFocus.x);
    expect((focus.y - zoomed.y) / zoomed.scale).toBeCloseTo(imagePointUnderFocus.y);
  });

  test("slider and scale round-trip", () => {
    const min = 0.25;

    expect(sliderToScale(0, min)).toBeCloseTo(min);
    expect(sliderToScale(1, min)).toBeCloseTo(min * MAX_ZOOM);
    for (const value of [0, 0.2, 0.5, 0.9, 1]) {
      expect(scaleToSlider(sliderToScale(value, min), min)).toBeCloseTo(value);
    }
  });

  test("the source square stays inside the image", () => {
    const image = { width: 3024, height: 4032 };
    let crop = initialCrop(image, FRAME);
    let seed = 7;
    const next = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };

    for (let i = 0; i < 200; i++) {
      crop =
        next() < 0.5
          ? panCrop(crop, (next() - 0.5) * 2000, (next() - 0.5) * 2000, image, FRAME)
          : zoomCrop(crop, crop.scale * (0.5 + next() * 1.5), { x: next() * FRAME, y: next() * FRAME }, image, FRAME);

      const square = sourceSquare(crop, FRAME);
      expect(square.sx).toBeGreaterThanOrEqual(-EPSILON);
      expect(square.sy).toBeGreaterThanOrEqual(-EPSILON);
      expect(square.sx + square.size).toBeLessThanOrEqual(image.width + EPSILON);
      expect(square.sy + square.size).toBeLessThanOrEqual(image.height + EPSILON);
    }
  });

  test("clamping pulls a stray crop back over the frame", () => {
    const image = { width: 1000, height: 1000 };

    const clamped = clampCrop({ scale: 0.01, x: 50, y: -5000 }, image, FRAME);

    expect(clamped.scale).toBeCloseTo(0.3);
    expect(coversFrame(clamped, image)).toBe(true);
  });
});
