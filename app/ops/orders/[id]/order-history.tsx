"use client";

import { useRef } from "react";
import { HOLD_REASON_LABELS, STAGE_LABELS } from "../../../../lib/labels";
import type { HistoryEvent } from "../../../../lib/order-history";
import { formatEventTime, formatShortDate } from "../../../format";
import { Icon, type IconName } from "../../../ui-icon";
import styles from "./order-history.module.css";

type Props = {
  orderId: string;
  receivedOn: string;
  /** The day a customer hold ran out, or null if none did. */
  ranOutOn: string | null;
  events: HistoryEvent[] | undefined;
  busy: boolean;
  failed: boolean;
  onRetry: () => void;
};

export function OrderHistory({ orderId, receivedOn, ranOutOn, events, busy, failed, onRetry }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  return (
    <section className={styles.history} aria-labelledby="history-heading" aria-busy={busy}>
      <h2 id="history-heading" ref={headingRef} tabIndex={-1}>Order history</h2>

      {busy && !events && <p className={styles.quiet} role="status">Loading history…</p>}

      {failed && (
        <div className={styles.failed} role="alert">
          <p>We couldn’t load the history of this order.</p>
          <button
            type="button"
            className="button-primary"
            onClick={() => {
              onRetry();
              // The button disappears when used.
              headingRef.current?.focus();
            }}
          >
            Retry
          </button>
        </div>
      )}

      {events && (
        <ol className={styles.timeline} reversed tabIndex={0} aria-labelledby="history-heading">
          {/* Worked out from the due date. There is no saved event. */}
          {ranOutOn && (
            <li data-action="reject">
              <span className={styles.marker} aria-hidden="true">
                <Icon name="close" size={22} weight={2.4} />
              </span>
              <div>
                <div className={styles.headline}>
                  <strong>Rejected</strong>
                  <span>System · <time dateTime={ranOutOn}>{formatShortDate(ranOutOn)}</time></span>
                </div>
                <p>The customer didn’t fix the problem by the due date.</p>
              </div>
            </li>
          )}
          {events.map((event) => {
            const icon = iconFor(event);
            return (
              <li key={`${orderId}-${event.sequence}`} data-action={event.action}>
                <span className={styles.marker} aria-hidden="true">
                  <Icon name={icon} size={22} weight={icon === "pause" ? 4 : 1.9} />
                </span>
                <div>
                  <div className={styles.headline}>
                    <strong>{titleFor(event)}</strong>
                    <span>
                      {event.actor} · <time dateTime={event.atUtc}>{formatEventTime(event.atUtc)}</time>
                    </span>
                  </div>
                  <p className={styles.stages}>
                    {STAGE_LABELS[event.fromStage]}
                    <Icon name="arrow" size={18} />
                    <span className="visually-hidden">to</span>
                    {STAGE_LABELS[event.toStage]}
                  </p>
                  {event.reason && (
                    <p className={styles.reason}>
                      Reason ({event.action === "reject" ? "Shown to customer" : HOLD_REASON_LABELS[event.reasonType ?? "INTERNAL"]}): {event.reason}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
          {/* Built from the received date. There is no saved event, so no time is known. */}
          <li>
            <span className={styles.marker} aria-hidden="true">
              <Icon name="inbox" size={21} weight={2} />
            </span>
            <div>
              <div className={styles.headline}>
                <strong>Received</strong>
                <span>System · <time dateTime={receivedOn}>{formatShortDate(receivedOn)}</time></span>
              </div>
            </div>
          </li>
        </ol>
      )}
    </section>
  );
}

function titleFor({ action, toStage }: HistoryEvent) {
  if (action === "hold") return "Put on hold";
  if (action === "reject") return "Rejected";
  if (action === "resume") return `Resumed to ${STAGE_LABELS[toStage]}`;
  return `Moved to ${STAGE_LABELS[toStage]}`;
}

function iconFor({ action, toStage }: HistoryEvent): IconName {
  if (action === "hold") return "pause";
  if (action === "reject") return "close";
  if (action === "resume") return "play";
  if (toStage === "SUBMITTED") return "document";
  if (toStage === "ISSUED") return "POLICE_CERT";
  return toStage === "DELIVERED" ? "DELIVERED" : "check";
}
