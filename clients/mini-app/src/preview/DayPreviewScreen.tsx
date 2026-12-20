import { useCallback } from "react";
import { ApiError } from "../api/ApiError";
import { useDayPreview, useExerciseNames } from "../api/queries";
import { useStartSession } from "../api/mutations";
import { messageFor, recoveryForCode } from "../errors/codes";
import { useT } from "../i18n/I18nProvider";
import { useMainButton } from "../telegram/useMainButton";
import { ErrorBanner } from "../ui/ErrorBanner";
import { Spinner } from "../ui/Spinner";
import { PreviewExerciseCard } from "./PreviewExerciseCard";

export interface DayPreviewScreenProps {
  programId: string;
  dayId: string;
  onStarted: (sessionId: string) => void;
  /** Called when a workout turns out to be open already, so the athlete lands in it. */
  onResumeCurrent: () => void;
  onLeave: () => void;
}

export function DayPreviewScreen({
  programId,
  dayId,
  onStarted,
  onResumeCurrent,
  onLeave,
}: DayPreviewScreenProps) {
  const { t } = useT();
  const preview = useDayPreview(programId, dayId);
  const { nameFor } = useExerciseNames();
  const start = useStartSession();

  const onStart = useCallback(() => {
    start.mutate(
      { programId, programDayId: dayId },
      {
        onSuccess: (session) => onStarted(session.id),
        onError: (error) => {
          // A workout being open already is not a failure the athlete should read about -- they
          // wanted to be in a workout, so take them to the one they have.
          if (recoveryForCode(error.errorCode) === "resumeCurrentSession") onResumeCurrent();
        },
      },
    );
  }, [start, programId, dayId, onStarted, onResumeCurrent]);

  useMainButton({
    text: t.preview.start,
    onClick: onStart,
    visible: preview.isSuccess,
    loading: start.isPending,
  });

  if (preview.isError) {
    const error = preview.error;
    return (
      <div className="screen">
        <ErrorBanner
          message={error instanceof ApiError ? messageFor(error.errorCode, t) : t.preview.loadFailed}
          onRetry={onLeave}
          retryLabel={t.common.backToToday}
        />
      </div>
    );
  }

  if (!preview.isSuccess) {
    return (
      <div className="screen">
        <Spinner label={t.preview.loading} />
      </div>
    );
  }

  const startError =
    start.error !== null && recoveryForCode(start.error.errorCode) !== "resumeCurrentSession"
      ? messageFor(start.error.errorCode, t)
      : null;

  const exercises = preview.data.exercises;
  const workingSets = exercises.reduce((total, exercise) => total + exercise.workingSetCount, 0);

  return (
    <div className="screen">
      <header className="session__header">
        <h1 className="title">{preview.data.label}</h1>
        <p className="subhead">
          {t.preview.summary(exercises.length, workingSets)}
        </p>
      </header>

      {startError === null ? null : <ErrorBanner message={startError} />}

      <ul className="session__exercises">
        {exercises.map((exercise) => (
          <PreviewExerciseCard key={exercise.exerciseId} exercise={exercise} name={nameFor(exercise.exerciseId)} />
        ))}
      </ul>
    </div>
  );
}
