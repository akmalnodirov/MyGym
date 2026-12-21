import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createBrowserRouter, createMemoryRouter } from "react-router";
import { useMemo } from "react";
import { createQueryClient } from "./api/queryClient";
import { AuthProvider } from "./auth/AuthProvider";
import { I18nProvider } from "./i18n/I18nProvider";
import { LanguageSync } from "./i18n/useLanguageSync";
import type { PickedPhoto } from "./avatar/loadPhoto";
import { PickedPhotoProvider } from "./avatar/PickedPhotoProvider";
import { ProfileDraftProvider } from "./profile/ProfileDraftProvider";
import { PendingSetIdsProvider } from "./session/PendingSetIdsProvider";
import { RestTimerProvider } from "./session/RestTimerProvider";
import { TelegramProvider } from "./telegram/TelegramProvider";
import type { TelegramRuntime } from "./telegram/runtime";
import { routes } from "./routes";

/**
 * The provider stack, outermost first.
 *
 * The order is load-bearing in two places:
 *
 *   - `RestTimerProvider` sits **above** the router, so a rest countdown survives navigating
 *     between screens. Inside the router it would be unmounted on every route change.
 *   - `I18nProvider` sits above `AuthProvider`, so the sign-in screens already speak the language
 *     last used on this device. `LanguageSync`, inside sign-in, then reconciles it with the server.
 *   - `PendingSetIdsProvider` also sits above the router, so a row's idempotency key survives a
 *     remount. An id lost mid-flight would let a re-tap create a duplicate set.
 *   - `ProfileDraftProvider` sits above the router too, so unsaved Profile edits survive the
 *     Language and Timezone pages and a switch to another tab.
 *   - `PickedPhotoProvider` sits above the router, so the photo picked on Profile reaches the crop
 *     screen, which is another route.
 *
 * `initialEntries` exists for tests, which need a memory router rather than the browser's history.
 * `initialPickedPhoto` exists for the development mocks' `crop` scenario, which opens the crop
 * screen with a sample photo; only the mock bootstrap passes it.
 */
export function App({
  runtime,
  initialEntries,
  initialPickedPhoto = null,
}: {
  runtime: TelegramRuntime;
  initialEntries?: string[];
  initialPickedPhoto?: PickedPhoto | null;
}) {
  const queryClient = useMemo(() => createQueryClient(), []);
  const router = useMemo(
    () =>
      initialEntries === undefined
        ? createBrowserRouter(routes)
        : createMemoryRouter(routes, { initialEntries }),
    [initialEntries],
  );

  return (
    <TelegramProvider runtime={runtime}>
      <I18nProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <LanguageSync />
            <RestTimerProvider>
              <PendingSetIdsProvider>
                <ProfileDraftProvider>
                  <PickedPhotoProvider initialPhoto={initialPickedPhoto}>
                    <RouterProvider router={router} />
                  </PickedPhotoProvider>
                </ProfileDraftProvider>
              </PendingSetIdsProvider>
            </RestTimerProvider>
          </AuthProvider>
        </QueryClientProvider>
      </I18nProvider>
    </TelegramProvider>
  );
}
