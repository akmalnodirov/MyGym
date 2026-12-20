import type { components } from "../api/generated";
import { restLabel } from "../session/restLabel";
import { Badge } from "../ui/Badge";
import { useT } from "../i18n/I18nProvider";

type PreviewExercise = components["schemas"]["PreviewExerciseResponse"];

/** One exercise of the day: its target, its warm-up steps and the working weight to aim for. */
export function PreviewExerciseCard({ exercise, name }: { exercise: PreviewExercise; name: string }) {
  const { t } = useT();
  const unit = t.common.unit[exercise.weightUnit];

  return (
    <li className="card preview-card">
      <h2 className="card__name">{name}</h2>
      <p className="card__target">
        {exercise.workingSetCount} × {exercise.targetRepMin}–{exercise.targetRepMax} ·{" "}
        {restLabel(exercise.restMinSeconds, exercise.restMaxSeconds, t)}
      </p>

      {exercise.warmup.length === 0 ? null : (
        <>
          <h3 className="card__section">{t.session.warmup}</h3>
          <ul className="preview-card__steps" aria-label={t.preview.warmupFor(name)}>
            {exercise.warmup.map((step, index) => (
              // Steps have no id and never reorder within a loaded preview.
              <li className="preview-card__step" key={index}>
                <span className="preview-card__figure">
                  {step.weight} {unit} × {step.reps}
                </span>
                {step.isOptional ? <Badge tone="neutral">{t.common.optional}</Badge> : null}
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="preview-card__working">
        <span className="preview-card__working-label">{t.session.working}</span>
        {/* A dash, never "null" or NaN: no history means no suggestion yet. */}
        <span className="preview-card__figure">
          {exercise.suggestedWorkingWeight === null ? "—" : `${exercise.suggestedWorkingWeight} ${unit}`}
        </span>
      </div>

      {exercise.notes === null ? null : <p className="preview-card__notes">{exercise.notes}</p>}
    </li>
  );
}
