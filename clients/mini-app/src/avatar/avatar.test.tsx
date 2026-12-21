import { beforeEach, describe, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "../../test/msw/server";
import { profile } from "../../test/msw/fixtures";
import type { components } from "../api/generated";
import { App } from "../App";
import { clearTokens } from "../auth/tokenStore";
import { I18nProvider } from "../i18n/I18nProvider";
import { createFakeRuntime, type FakeTelegramRuntime } from "../telegram/fake-runtime";
import { Avatar } from "./Avatar";
import { initialsOf } from "./initials";
import { loadPhoto } from "./loadPhoto";

vi.mock("./loadPhoto", () => ({ loadPhoto: vi.fn() }));

type Profile = components["schemas"]["ProfileResponse"];
type AvatarResponse = components["schemas"]["AvatarResponse"];

const AVATAR_ID = "0198f6a0-0000-7000-8000-0000000000aa";
const uploaded: AvatarResponse = {
  source: "Uploaded",
  url: `/api/avatars/${AVATAR_ID}`,
  upload: {
    id: AVATAR_ID,
    url: `/api/avatars/${AVATAR_ID}`,
    fileName: "avatar.jpg",
    contentType: "image/jpeg",
    sizeBytes: 21_000,
  },
};
const telegram: AvatarResponse = { source: "Telegram", url: "https://t.me/i/userpic/320/abc.jpg", upload: null };

let runtime: FakeTelegramRuntime;

beforeEach(() => {
  clearTokens();
  runtime = createFakeRuntime({ initData: "signed" });
  vi.mocked(loadPhoto).mockReset();
});

function serveProfile(avatar: AvatarResponse | null): void {
  let current: Profile = { ...profile, avatar };
  server.use(
    http.get("/api/me", () => HttpResponse.json(current)),
    http.delete("/api/me/avatar", () => {
      current = { ...current, avatar: telegram };
      return HttpResponse.json(current);
    }),
  );
}

function openProfile() {
  return render(<App runtime={runtime} initialEntries={["/profile"]} />);
}

function fileInput(): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (input === null) throw new Error("No file input on Profile.");
  return input;
}

const photoFile = () => new File([new Uint8Array([1, 2, 3])], "me.jpg", { type: "image/jpeg" });

describe("initialsOf", () => {
  test("takes the first letter, upper-cased for the language", () => {
    expect(initialsOf("akmal", "en")).toBe("A");
    expect(initialsOf("ömer", "en")).toBe("Ö");
    expect(initialsOf("o'tkir", "uz")).toBe("O");
  });

  test("keeps a whole emoji rather than half of it", () => {
    expect(initialsOf("👍x", "en")).toBe("👍");
  });
});

describe("the Avatar", () => {
  test("falls back to initials when the image fails", () => {
    render(
      <I18nProvider>
        <Avatar url="https://t.me/i/userpic/320/gone.jpg" firstName="Akmal" size={80} />
      </I18nProvider>,
    );

    fireEvent.error(screen.getByRole("img"));

    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText("A")).toBeInTheDocument();
  });
});

describe("the Profile card", () => {
  test("shows the uploaded photo", async () => {
    serveProfile(uploaded);
    openProfile();

    const image = await screen.findByRole("img", { name: "Profile photo" });
    expect(image).toHaveAttribute("src", uploaded.url);
    expect(screen.getByText("Akmal")).toBeInTheDocument();
    expect(screen.getByText("@akmal")).toBeInTheDocument();
  });

  test("shows the Telegram photo", async () => {
    serveProfile(telegram);
    openProfile();

    expect(await screen.findByRole("img", { name: "Profile photo" })).toHaveAttribute("src", telegram.url);
  });

  test("shows initials when there is no avatar", async () => {
    serveProfile(null);
    openProfile();

    await screen.findByText("@akmal");
    expect(screen.queryByRole("img", { name: "Profile photo" })).toBeNull();
    expect(screen.getByText("A")).toBeInTheDocument();
  });

  test("Remove shows only for an uploaded photo", async () => {
    serveProfile(telegram);
    openProfile();

    await screen.findByRole("img", { name: "Profile photo" });
    expect(screen.getByRole("button", { name: "Change photo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  test("Remove sends DELETE and shows the Telegram photo after", async () => {
    serveProfile(uploaded);
    openProfile();

    await userEvent.click(await screen.findByRole("button", { name: "Remove" }));

    await waitFor(() =>
      expect(screen.getByRole("img", { name: "Profile photo" })).toHaveAttribute("src", telegram.url),
    );
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  test("a remove failure shows the removeFailed banner", async () => {
    serveProfile(uploaded);
    server.use(http.delete("/api/me/avatar", () => HttpResponse.json({ title: "gone", errorCode: "identity.user_not_found" }, { status: 404 })));
    openProfile();

    await userEvent.click(await screen.findByRole("button", { name: "Remove" }));

    expect(await screen.findByText("The photo wasn't removed. Try again.")).toBeInTheDocument();
  });

  test("an undecodable photo shows cannotOpen and does not navigate", async () => {
    serveProfile(null);
    vi.mocked(loadPhoto).mockRejectedValue(new Error("decode failed"));
    openProfile();
    await screen.findByText("@akmal");

    await userEvent.upload(fileInput(), photoFile());

    expect(await screen.findByText("This photo can't be opened. Choose another.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Move and scale" })).toBeNull();
  });

  test("picking a photo opens the crop screen", async () => {
    serveProfile(null);
    vi.mocked(loadPhoto).mockResolvedValue({
      source: document.createElement("canvas"),
      width: 800,
      height: 600,
      displayUrl: "data:image/png;base64,",
    });
    openProfile();
    await screen.findByText("@akmal");

    await userEvent.upload(fileInput(), photoFile());

    expect(await screen.findByRole("heading", { name: "Move and scale" })).toBeInTheDocument();
  });

  // A file input fires no change event when the same file is chosen again, so its value is
  // cleared after every pick; otherwise re-choosing the photo after Back would do nothing.
  test("picking the same file again opens the crop screen again", async () => {
    serveProfile(null);
    vi.mocked(loadPhoto).mockRejectedValue(new Error("decode failed"));
    openProfile();
    await screen.findByText("@akmal");

    await userEvent.upload(fileInput(), photoFile());

    await screen.findByText("This photo can't be opened. Choose another.");
    expect(fileInput().value).toBe("");
  });
});

// A large photo can take a moment to decode; a tab switch meanwhile must not be undone by it.
test("a photo that finishes decoding after the user left Profile does not open the crop screen", async () => {
  serveProfile(null);
  let finishDecoding: (photo: Awaited<ReturnType<typeof loadPhoto>>) => void = () => undefined;
  vi.mocked(loadPhoto).mockReturnValue(new Promise((resolve) => (finishDecoding = resolve)));
  openProfile();
  await screen.findByText("@akmal");

  await userEvent.upload(fileInput(), photoFile());
  await userEvent.click(screen.getByRole("button", { name: "History" }));
  await act(async () =>
    finishDecoding({ source: document.createElement("canvas"), width: 800, height: 600, displayUrl: "data:," }),
  );

  expect(screen.queryByRole("heading", { name: "Move and scale" })).toBeNull();
  expect(screen.getByRole("heading", { name: "History" })).toBeInTheDocument();
});

