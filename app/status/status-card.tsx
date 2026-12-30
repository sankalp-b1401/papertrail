import type { RefObject } from "react";
import { STAGE_LABELS } from "../../lib/labels";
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
  return (
    <Ticket kind="status" art={<Documents className={styles.documents} />}>
      <div>
        <p className={styles.eyebrow}>Order status</p>
        <div className={styles.heading}>
          <h1 ref={headingRef} tabIndex={-1}>
            {status.reference}: {SERVICE_TITLES[status.service]}
          </h1>
          <span className={styles.chip}>{STAGE_LABELS[status.stage]}</span>
        </div>
      </div>
      <div>
        <p className={styles.message}>{status.message}</p>
        <p className={styles.updated}>
          Last updated: <time dateTime={status.updatedOn}>{formatShortDate(status.updatedOn)}</time>
        </p>
      </div>
      <ProgressSteps variant="customer" stage={status.stage} />
      <button type="button" className="button-primary" onClick={onReset}>
        Track another order
      </button>
    </Ticket>
  );
}
