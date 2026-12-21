import { beforeEach, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { server } from "../../test/msw/server";
import { profile } from "../../test/msw/fixtures";
import type { components } from "../api/generated";
import { App } from "../App";
import { clearTokens } from "../auth/tokenStore";
import { createFakeRuntime, type FakeTelegramRuntime } from "../telegram/fake-runtime";
import { CROP_FRAME_PX } from "./CropScreen";
import { encodeAvatar } from "./encodeAvatar";
import { loadPhoto } from "./loadPhoto";

vi.mock("./loadPhoto", () => ({ loadPhoto: vi.fn() }));
vi.mock("./encodeAvatar", () => ({ encodeAvatar: vi.fn() }));

type Profile = components["schemas"]["ProfileResponse"];

const PHOTO = { width: 800, height: 600 };
const AVATAR_URL = "/api/avatars/0198f6a0-0000-7000-8000-0000000000bb";
const savedProfile: Profile = {
  ...profile,
  avatar: {
    source: "Uploaded",
    url: AVATAR_URL,
    upload: {
      id: "0198f6a0-0000-7000-8000-0000000000bb",
      url: AVATAR_URL,
      fileName: "avatar.jpg",
      contentType: "image/jpeg",
      sizeBytes: 20_000,
    },
  },
};

let runtime: FakeTelegramRuntime;
let puts: number;

beforeEach(() => {
  clearTokens();
  runtime = createFakeRuntime({ initData: "signed" });
  puts = 0;
  vi.mocked(loadPhoto).mockResolvedValue({
    source: document.createElement("canvas"),
    ...PHOTO,
    displayUrl: "data:image/png;base64,",
  });
  vi.mocked(encodeAvatar).mockReset().mockResolvedValue(new Blob([new Uint8Array(20_000)], { type: "image/jpeg" }));
});

function uploadAnswers(...statuses: number[]): void {
  server.use(
    http.put("/api/me/avatar", async () => {
      const status = statuses[puts] ?? 200;
      puts += 1;
      await delay(50);
      return status === 200
        ? HttpResponse.json(savedProfile)
        : HttpResponse.json({ title: "rejected", errorCode: "avatar.dimensions_invalid" }, { status });
    }),
  );
}

async function openCropWithPhoto(): Promise<void> {
  render(<App runtime={runtime} initialEntries={["/profile"]} />);
  await screen.findByText("@akmal");
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (input === null) throw new Error("No file input on Profile.");
  await userEvent.upload(input, new File([new Uint8Array([1])], "me.jpg", { type: "image/jpeg" }));
  await screen.findByRole("heading", { name: "Move and scale" });
}

test("Save uploads the encoded square and returns to Profile with the notice", async () => {
  uploadAnswers(200);
  await openCropWithPhoto();

  act(() => runtime.mainButton.click());

  expect(await screen.findByRole("heading", { name: "Profile" })).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Saved");
  expect(screen.getByRole("img", { name: "Profile photo" })).toHaveAttribute("src", AVATAR_URL);
  expect(puts).toBe(1);
});

test("a second Save while uploading sends nothing", async () => {
  uploadAnswers(200);
  await openCropWithPhoto();

  act(() => {
    runtime.mainButton.click();
    runtime.mainButton.click();
  });
  await screen.findByRole("heading", { name: "Profile" });

  expect(puts).toBe(1);
  expect(encodeAvatar).toHaveBeenCalledTimes(1);
});

test("an upload failure keeps the crop and shows uploadFailed; Save again retries", async () => {
  uploadAnswers(422, 200);
  await openCropWithPhoto();

  act(() => runtime.mainButton.click());
  expect(await screen.findByText("The photo wasn't saved. Try again.")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Move and scale" })).toBeInTheDocument();

  act(() => runtime.mainButton.click());
  expect(await screen.findByRole("heading", { name: "Profile" })).toBeInTheDocument();
  expect(puts).toBe(2);
});

test("an encoding failure shows uploadFailed and uploads nothing", async () => {
  uploadAnswers(200);
  vi.mocked(encodeAvatar).mockRejectedValue(new Error("too large at every quality"));
  await openCropWithPhoto();

  act(() => runtime.mainButton.click());

  expect(await screen.findByText("The photo wasn't saved. Try again.")).toBeInTheDocument();
  expect(puts).toBe(0);
});

test("the slider zooms", async () => {
  uploadAnswers(200);
  await openCropWithPhoto();

  fireEvent.change(screen.getByRole("slider", { name: "Zoom" }), { target: { value: "1" } });
  act(() => runtime.mainButton.click());

  await waitFor(() => expect(encodeAvatar).toHaveBeenCalled());
  const minScale = CROP_FRAME_PX / PHOTO.height;
  const square = vi.mocked(encodeAvatar).mock.calls[0]?.[1];
  expect(square?.size).toBeCloseTo(CROP_FRAME_PX / (4 * minScale));
});

test("dragging moves the photo, and stops at its edge", async () => {
  uploadAnswers(200);
  await openCropWithPhoto();
  const surface = screen.getByTestId("crop-surface");

  fireEvent.pointerDown(surface, { pointerId: 1, clientX: 100, clientY: 100 });
  fireEvent.pointerMove(surface, { pointerId: 1, clientX: 400, clientY: 100 });
  fireEvent.pointerUp(surface, { pointerId: 1, clientX: 400, clientY: 100 });
  act(() => runtime.mainButton.click());

  await waitFor(() => expect(encodeAvatar).toHaveBeenCalled());
  const square = vi.mocked(encodeAvatar).mock.calls[0]?.[1];
  // Dragged right past the photo's left edge: the crop stops with that edge at the frame's.
  expect(square?.sx).toBeCloseTo(0);
  expect(square?.size).toBeCloseTo(PHOTO.height);
});

test("without a picked photo the screen goes back to Profile", async () => {
  render(<App runtime={runtime} initialEntries={["/profile/photo"]} />);

  expect(await screen.findByRole("heading", { name: "Profile" })).toBeInTheDocument();
});

test("the Main button reads Save in the current language", async () => {
  await openCropWithPhoto();

  expect(runtime.mainButton.text).toBe("Save");
  expect(runtime.mainButton.visible).toBe(true);
});

test("vertical swipes are off on the crop screen and back on after", async () => {
  uploadAnswers(200);
  expect(runtime.verticalSwipesEnabled).toBe(true);
  await openCropWithPhoto();

  expect(runtime.verticalSwipesEnabled).toBe(false);

  act(() => runtime.mainButton.click());
  await screen.findByRole("heading", { name: "Profile" });
  expect(runtime.verticalSwipesEnabled).toBe(true);
});

test("the photo goes up as the multipart part named file, and Profile shows it", async () => {
  // Every byte value, so a text decoding anywhere on the way would show.
  const bytes = Uint8Array.from({ length: 1024 }, (_, i) => i % 256);
  const jpeg = new Blob([bytes], { type: "image/jpeg" });
  vi.mocked(encodeAvatar).mockResolvedValue(jpeg);
  await openCropWithPhoto();

  act(() => runtime.mainButton.click());

  const image = await screen.findByRole("img", { name: "Profile photo" });
  const response = await fetch(image.getAttribute("src") ?? "");
  expect(response.headers.get("content-type")).toBe("image/jpeg");
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
});

// Back while the upload is in flight: the upload may still land, but it must not pull the user
// back to Profile from wherever they went next.
test("a save that lands after Back does not navigate", async () => {
  server.use(
    http.put("/api/me/avatar", async () => {
      await delay(300);
      return HttpResponse.json(savedProfile);
    }),
  );
  await openCropWithPhoto();

  act(() => runtime.mainButton.click());
  act(() => runtime.backButton.click());
  await userEvent.click(await screen.findByRole("button", { name: /Language/ }));
  await screen.findByRole("heading", { name: "Language" });
  await act(() => delay(500));

  expect(screen.getByRole("heading", { name: "Language" })).toBeInTheDocument();
});

