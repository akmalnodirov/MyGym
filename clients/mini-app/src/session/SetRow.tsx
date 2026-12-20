import { useState } from "react";
import { CheckButton, type CheckState } from "../ui/CheckButton";
import { Stepper } from "../ui/Stepper";
import type { SetRow as Row, RowStatus } from "./setRows";
import { useT } from "../i18n/I18nProvider";

export interface SetRowProps {
  row: Row;
  status: RowStatus;
  loadingIncrement: number;
  readOnly: boolean;
  onLog: (values: { weight: number; reps: number; rir: number | null }) => void;
}

function checkStateOf(status: RowStatus): CheckState {
  if (status === "inFlight") return "saving";
  if (status === "logged") return "logged";
  if (status === "failed") return "failed";
  return "pending";
}

/**
 * One set: the weight and reps it expects, and a single tap on the check to confirm them.
 *
 * Tapping a number swaps it for a stepper, so adjusting is in reach without making the common case
 * -- the prescribed numbers are right -- cost more than one tap.
 */
export function SetRow({ row, status, loadingIncrement, readOnly, onLog }: SetRowProps) {
  const { t } = useT();
  const setText = t.session.set;
  const [weight, setWeight] = useState(row.weight);
  const [reps, setReps] = useState(row.reps);
  const [rir, setRir] = useState<number | null>(row.rir);
  const [editing, setEditing] = useState<"none" | "weight" | "reps" | "rir">("none");

  const unit = t.common.unit[row.unit];
  const position = row.kind === "Warmup" ? setText.warmupPosition(row.ordinal + 1) : setText.workingPosition(row.ordinal + 1);
  const check = checkStateOf(status);

  // An in-flight set renders as confirmed, not as still-pending. That is the entire point of
  // logging optimistically: the athlete taps once and the row is done, because they are already
  // racking the bar. The only difference is the check's spinner saying it is still saving.
  if (check === "logged" || check === "saving") {
    return (
      <li className={`set-row set-row--logged${check === "saving" ? " set-row--saving" : ""}`} data-testid={`row-${row.rowKey}`}>
        <span className="set-row__values">
          <span className="set-row__figure">
            {row.weight} {unit} × {row.reps}
          </span>
          {row.rir === null ? null : <span className="set-row__rir">{setText.rir} {row.rir}</span>}
        </span>
        <CheckButton state={check} label={check === "saving" ? setText.saving(position) : setText.logged(position)} />
      </li>
    );
  }

  if (readOnly) {
    return (
      <li className="set-row set-row--readonly" data-testid={`row-${row.rowKey}`}>
        <span className="set-row__values">
          <span className="set-row__figure set-row__figure--muted">
            {row.weight} {unit} × {row.reps}
          </span>
        </span>
        <span className="visually-hidden">{setText.notLogged(position)}</span>
      </li>
    );
  }

  const failed = check === "failed";

  return (
    <li className={`set-row${failed ? " set-row--failed" : ""}`} data-testid={`row-${row.rowKey}`}>
      <span className="set-row__values">
        {editing === "weight" ? (
          <Stepper
            value={weight}
            step={loadingIncrement}
            min={0}
            max={1000}
            label={setText.weightFor(position)}
            suffix={unit}
            onChange={setWeight}
          />
        ) : (
          <button
            type="button"
            className="set-row__number"
            aria-label={setText.adjustWeight(position, `${weight} ${unit}`)}
            onClick={() => setEditing("weight")}
          >
            {weight}
            <span className="set-row__unit">{unit}</span>
          </button>
        )}

        <span className="set-row__times" aria-hidden="true">
          ×
        </span>

        {editing === "reps" ? (
          <Stepper value={reps} step={1} min={1} max={100} label={setText.repsFor(position)} onChange={setReps} />
        ) : (
          <button
            type="button"
            className="set-row__number"
            aria-label={setText.adjustReps(position, reps)}
            onClick={() => setEditing("reps")}
          >
            {reps}
          </button>
        )}

        {row.kind === "Working" ? (
          editing === "rir" ? (
            <Stepper value={rir ?? 2} step={1} min={0} max={10} label={setText.rirFor(position)} onChange={setRir} />
          ) : (
            <button
              type="button"
              className="set-row__rir-button"
              aria-label={setText.addRir(position)}
              onClick={() => {
                setRir(rir ?? 2);
                setEditing("rir");
              }}
            >
              {rir === null ? setText.rir : `${setText.rir} ${rir}`}
            </button>
          )
        ) : null}

        {row.isOptional ? <span className="set-row__optional">{t.common.optional}</span> : null}

        {failed ? (
          <span className="set-row__unsynced" role="status">
            {setText.notSaved}
          </span>
        ) : null}
      </span>

      <CheckButton state={check} label={setText.log(position)} onClick={() => onLog({ weight, reps, rir })} />
    </li>
  );
}
