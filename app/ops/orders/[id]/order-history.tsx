"use client";

import { useRef } from "react";
import { formatDateTime, STAGE_LABELS } from "../../../../lib/labels";
import type { HistoryEvent } from "../../../../lib/order-history";
import { Icon } from "../../../ui-icon";
import styles from "./order-history.module.css";

type Props = {
  orderId: string;
  events: HistoryEvent[] | undefined;
  busy: boolean;
  failed: boolean;
  onRetry: () => void;
};

export function OrderHistory({ orderId, events, busy, failed, onRetry }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  return (
    <section className={styles.history} aria-labelledby="history-heading" aria-busy={busy}>
      <h2 id="history-heading" ref={headingRef} tabIndex={-1}>
        <Icon name="history" /> Order history
      </h2>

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

      {events?.length === 0 && (
        <>
          <strong>This order hasn’t been updated yet</strong>
          <p className={styles.quiet}>
            Each stage change made in PaperTrail is listed here, with who made it and when.
          </p>
        </>
      )}

      {events && events.length > 0 && (
        <ol className={styles.timeline} reversed>
          {events.map((event) => (
            <li key={`${orderId}-${event.sequence}`}>
              <span className={styles.marker} data-action={event.action} aria-hidden="true">
                <Icon name={iconFor(event)} size={17} />
              </span>
              <div className={styles.change}>
                <strong>{titleFor(event)}</strong>
                <p className={styles.stages}>
                  {STAGE_LABELS[event.fromStage]}
                  <Icon name="arrow" size={16} />
                  <span className="visually-hidden">to</span>
                  {STAGE_LABELS[event.toStage]}
                </p>
                {event.reason && (
                  <div className={styles.reason}>
                    <strong>Reason for hold</strong>
                    <p>{event.reason}</p>
                  </div>
                )}
              </div>
              <div className={styles.who}>
                <p>By <strong>{event.actor}</strong></p>
                <time dateTime={event.atUtc}>{formatDateTime(event.atUtc)}</time>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function titleFor({ action, toStage }: HistoryEvent) {
  if (action === "hold") return "Put on hold";
  if (action === "resume") return "Resumed";
  return `Moved to ${STAGE_LABELS[toStage]}`;
}

function iconFor({ action, toStage }: HistoryEvent) {
  if (action === "hold") return "pause";
  if (action === "resume") return "play";
  return toStage === "DELIVERED" ? "DELIVERED" : "check";
}
