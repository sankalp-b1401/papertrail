import { STAGE_LABELS } from "../lib/labels";
import { ON_HOLD, type Stage, STAGES } from "../lib/orders";
import styles from "./progress-steps.module.css";
import { Icon } from "./ui-icon";

type Props = {
  stage: Stage;
  heldFrom?: Stage | null;
  variant: "customer" | "staff";
};

export function ProgressSteps({ stage, heldFrom = null, variant }: Props) {
  const held = stage === ON_HOLD;
  const position = STAGES.findIndex((value) => value === (held ? heldFrom : stage));

  return (
    <ol className={styles.steps} data-variant={variant} aria-label="Order progress">
      {STAGES.map((value, index) => {
        const current = index === position;
        const done = index < position || (current && stage === "DELIVERED");
        const state = done ? "done" : current ? (held ? "paused" : "current") : "open";
        return (
          <li key={value} data-state={state} aria-current={current ? "step" : undefined}>
            <span className={styles.marker} aria-hidden="true">
              {done && <Icon name="check" size={32} weight={3.4} />}
              {state === "paused" && <Icon name="pause" size={32} weight={4.8} />}
            </span>
            <span className={styles.label}>
              {STAGE_LABELS[value]}
              {state === "paused" && <span className="visually-hidden"> (paused)</span>}
              {done && <span className="visually-hidden"> (done)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
