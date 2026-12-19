import { useCallback } from "react";
import { ApiError } from "../api/ApiError";
import { useDayPreview, useExerciseNames } from "../api/queries";
import { useStartSession } from "../api/mutations";
import { messageForCode, recoveryForCode } from "../errors/codes";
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
    text: "Start workout",
    onClick: onStart,
    visible: preview.isSuccess,
    loading: start.isPending,
  });

  if (preview.isError) {
    const error = preview.error;
    return (
      <div className="screen">
        <ErrorBanner
          message={error instanceof ApiError ? messageForCode(error.errorCode) : "Could not load this day."}
          onRetry={onLeave}
          retryLabel="Back to today"
        />
      </div>
    );
  }

  if (!preview.isSuccess) {
    return (
      <div className="screen">
        <Spinner label="Loading day" />
      </div>
    );
  }

  const startError =
    start.error !== null && recoveryForCode(start.error.errorCode) !== "resumeCurrentSession"
      ? messageForCode(start.error.errorCode)
      : null;

  const exercises = preview.data.exercises;
  const workingSets = exercises.reduce((total, exercise) => total + exercise.workingSetCount, 0);

  return (
    <div className="screen">
      <header className="session__header">
        <h1 className="title">{preview.data.label}</h1>
        <p className="subhead">
          {exercises.length} exercise{exercises.length === 1 ? "" : "s"} · {workingSets} working set
          {workingSets === 1 ? "" : "s"}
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
