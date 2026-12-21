import { useEffect, useRef, useState } from "react";
import {
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
  type RouteObject,
} from "react-router";
import { useBackButton } from "./telegram/useBackButton";
import { useT } from "./i18n/I18nProvider";
import type { Messages } from "./i18n/en";
import { useColorScheme } from "./telegram/useColorScheme";
import { ErrorBoundary } from "./ErrorBoundary";
import { TabBar } from "./ui/TabBar";
import type { IconName } from "./ui/Icon";
import { TodayScreen } from "./today/TodayScreen";
import { DayPreviewScreen } from "./preview/DayPreviewScreen";
import { SessionScreen } from "./session/SessionScreen";
import { HistoryScreen } from "./history/HistoryScreen";
import { ProfileScreen } from "./profile/ProfileScreen";
import { LanguageScreen } from "./profile/LanguageScreen";
import { TimezoneScreen } from "./profile/TimezoneScreen";
import { CropScreen } from "./avatar/CropScreen";

/** The top-level screens. Each is a tab: no Back button, and switching between them never stacks. */
export const TAB_ROOTS = ["/", "/history", "/profile"] as const;

const TABS: { path: (typeof TAB_ROOTS)[number]; labelKey: keyof Messages["tabs"]; icon: IconName }[] = [
  { path: "/", labelKey: "today", icon: "today" },
  { path: "/history", labelKey: "history", icon: "history" },
  { path: "/profile", labelKey: "profile", icon: "profile" },
];

function isTabRoot(pathname: string): boolean {
  return (TAB_ROOTS as readonly string[]).includes(pathname);
}

// Where Back goes when there is no history: Profile's settings pages belong to Profile.
function parentOf(pathname: string): string {
  return pathname.startsWith("/profile/") ? "/profile" : "/";
}

/**
 * The shell every route renders inside.
 *
 * It owns what is global rather than per-screen: the colour scheme, the tab bar, and the back
 * button's mapping to history depth. Screens declare their main button
 * individually, because that one changes with what the screen does.
 */
function Shell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useT();
  useColorScheme();

  // Whether there is anywhere to go back to comes from the route, not from window.history.
  // Reading window.history.state.idx coupled this to the browser router -- a memory router never
  // touches it -- and it is also wrong for a deep link: Telegram can open the app straight on a
  // session with an empty history, where the athlete still needs a way back to Today. Tab roots
  // are reached from the tab bar, so they have no Back.
  const atTabRoot = isTabRoot(location.pathname);

  // Counts in-app navigations so going back can use history when there is history, and fall back
  // to the parent (Today, or Profile for its settings pages) when the app was opened directly on a
  // child route.
  const visits = useRef(0);
  useEffect(() => {
    visits.current += 1;
  }, [location.key]);

  useBackButton({
    canGoBack: !atTabRoot,
    onBack: () =>
      void (visits.current > 1 ? navigate(-1) : navigate(parentOf(location.pathname), { replace: true })),
  });

  return (
    <>
      {/* Keyed by path so each screen enters with its transition: a slide when pushed, a fade
          between tabs. */}
      <div key={location.pathname} className={atTabRoot ? "view view--tab" : "view view--pushed"}>
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </div>
      {atTabRoot ? (
        <TabBar
          tabs={TABS.map((tab) => ({ path: tab.path, label: t.tabs[tab.labelKey], icon: tab.icon }))}
          navigationLabel={t.tabs.navigation}
          activePath={location.pathname}
          // replace: tabs are siblings, so moving between them must not build a Back history.
          onSelect={(path) => void navigate(path, { replace: true })}
        />
      ) : null}
    </>
  );
}

function TodayRoute() {
  const navigate = useNavigate();
  return (
    <TodayScreen
      onOpenDay={(programId, dayId) => void navigate(`/programs/${programId}/days/${dayId}`)}
      onResume={(sessionId) => void navigate(`/sessions/${sessionId}`)}
    />
  );
}

function DayPreviewRoute() {
  const navigate = useNavigate();
  const { programId, dayId } = useParams();

  if (programId === undefined || dayId === undefined) return <Navigate to="/" replace />;

  return (
    <DayPreviewScreen
      programId={programId}
      dayId={dayId}
      // replace, not push: the preview is where Start was tapped, and going back to it from a live
      // session would offer to start a second one.
      onStarted={(sessionId) => void navigate(`/sessions/${sessionId}`, { replace: true })}
      onResumeCurrent={() => void navigate("/", { replace: true })}
      onLeave={() => void navigate("/", { replace: true })}
    />
  );
}

function SessionRoute() {
  const navigate = useNavigate();
  const { sessionId } = useParams();

  if (sessionId === undefined) return <Navigate to="/" replace />;

  return (
    <SessionScreen sessionId={sessionId} onLeave={() => void navigate("/", { replace: true })} />
  );
}

function HistoryRoute() {
  const navigate = useNavigate();
  return <HistoryScreen onOpenSession={(sessionId) => void navigate(`/sessions/${sessionId}`)} />;
}

/** The history state the crop screen leaves on Profile after a save, so Profile says "Saved". */
interface PhotoSavedState {
  photoSaved: true;
}

function isPhotoSavedState(state: unknown): state is PhotoSavedState {
  return typeof state === "object" && state !== null && (state as Partial<PhotoSavedState>).photoSaved === true;
}

function ProfileRoute() {
  const navigate = useNavigate();
  const location = useLocation();
  // Read once, then cleared from the history entry: coming back to Profile from Language later
  // must not say "Saved" again.
  const [photoSaved] = useState(() => isPhotoSavedState(location.state));
  const cleared = useRef(false);
  useEffect(() => {
    if (!photoSaved || cleared.current) return;
    cleared.current = true;
    void navigate(location.pathname, { replace: true, state: null });
  }, [photoSaved, navigate, location.pathname]);

  return (
    <ProfileScreen
      onOpenLanguage={() => void navigate("/profile/language")}
      onOpenTimezone={() => void navigate("/profile/timezone")}
      onOpenCrop={() => void navigate("/profile/photo")}
      photoSaved={photoSaved}
    />
  );
}

function CropRoute() {
  const navigate = useNavigate();
  const state: PhotoSavedState = { photoSaved: true };
  // replace: Back from Profile must not reopen a crop whose photo is already saved.
  return <CropScreen onDone={() => void navigate("/profile", { replace: true, state })} />;
}

/**
 * Back to the Profile underneath a settings page. A page opened directly ("default" marks the
 * first history entry) has nothing underneath, so it goes to Profile instead of leaving the app.
 */
function useBackToProfile(): () => void {
  const navigate = useNavigate();
  const location = useLocation();
  return () => void (location.key === "default" ? navigate("/profile", { replace: true }) : navigate(-1));
}

function LanguageRoute() {
  return <LanguageScreen onChosen={useBackToProfile()} />;
}

function TimezoneRoute() {
  return <TimezoneScreen onChosen={useBackToProfile()} />;
}

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Shell />,
    children: [
      { index: true, element: <TodayRoute /> },
      { path: "programs/:programId/days/:dayId", element: <DayPreviewRoute /> },
      { path: "sessions/:sessionId", element: <SessionRoute /> },
      { path: "history", element: <HistoryRoute /> },
      { path: "profile", element: <ProfileRoute /> },
      { path: "profile/language", element: <LanguageRoute /> },
      { path: "profile/timezone", element: <TimezoneRoute /> },
      { path: "profile/photo", element: <CropRoute /> },
      // Telegram can open the Mini App on a start-parameter path we do not serve; land on Today
      // rather than on nothing.
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
];
