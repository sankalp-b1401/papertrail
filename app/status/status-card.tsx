import type { RefObject } from "react";
import { FLAG_LABELS, STAGE_LABELS } from "../../lib/labels";
import { ON_HOLD } from "../../lib/orders";
import type { PublicStatus } from "../../lib/public-status";
import { formatShortDate, SERVICE_TITLES } from "../format";
import { Documents } from "../illustrations";
import { ProgressSteps } from "../progress-steps";
import styles from "./status.module.css";
import { Ticket } from "./ticket";

type Props = {
  status: PublicStatus;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onReset: () => void;
};

export function StatusCard({ status, headingRef, onReset }: Props) {
  const { problem } = status;
  const tone = problem && (problem.rejected ? "rejected" : "held");
  const label = problem?.rejected ? FLAG_LABELS.REJECTED : STAGE_LABELS[problem ? ON_HOLD : status.stage];
  return (
    <Ticket kind="status" art={<Documents className={styles.documents} />}>
      <div>
        <p className={styles.eyebrow}>Order status</p>
        <div className={styles.heading}>
          <h1 ref={headingRef} tabIndex={-1}>
            {status.reference}: {SERVICE_TITLES[status.service]}
          </h1>
          <span className={styles.chip} data-tone={tone}>{label}</span>
        </div>
      </div>
      <div>
        <p className={styles.message}>{status.message}</p>
        {problem && (
          <div className={styles.hold} data-tone={tone}>
            <p><strong>Reason:</strong> {problem.reason}</p>
            {problem.fixBy && (
              <p><strong>{problem.rejected ? "Needed by:" : "Fix this by:"}</strong> <time dateTime={problem.fixBy}>{formatShortDate(problem.fixBy)}</time></p>
            )}
          </div>
        )}
        <p className={styles.updated}>
          Last updated: <time dateTime={status.updatedOn}>{formatShortDate(status.updatedOn)}</time>
        </p>
      </div>
      <ProgressSteps variant="customer" stage={problem ? ON_HOLD : status.stage} heldFrom={status.stage} rejected={problem?.rejected} />
      <button type="button" className="button-primary" onClick={onReset}>
        Track another order
      </button>
    </Ticket>
  );
}
