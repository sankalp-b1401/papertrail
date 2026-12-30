"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { FLAG_LABELS, formatDate, HOLD_REASON_LABELS, STAGE_LABELS, statusLabel } from "../../../../lib/labels";
import { allowedMoves, type Move } from "../../../../lib/moves";
import { ON_HOLD, REJECTED, type Stage } from "../../../../lib/orders";
import { ranOutOn } from "../../../../lib/rejection";
import { formatShortDate, SERVICE_TITLES } from "../../../format";
import { ProgressSteps } from "../../../progress-steps";
import { Icon } from "../../../ui-icon";
import { CopyReference } from "../../copy-reference";
import styles from "../../ops.module.css";
import { useStageChange } from "../../use-stage-change";
import { OrderHistory } from "./order-history";
import { OrderPager } from "./order-pager";
import detail from "./order.module.css";
import { useOrder } from "./use-order";

const ADVANCE_LABELS: Partial<Record<Stage, string>> = {
  DOCS_CHECKED: "Mark as checked",
  SUBMITTED: "Mark as submitted",
  ISSUED: "Mark as issued",
  DELIVERED: "Mark as delivered",
};

function moveLabel({ action, toStage }: Move) {
  if (action === "hold") return "Put on hold";
  if (action === "reject") return "Reject order";
  if (action === "resume") return "Resume order";
  return ADVANCE_LABELS[toStage] ?? STAGE_LABELS[toStage];
}

export function OrderView({ id }: { id: string }) {
  const { order: orderRead, history, inconsistent, busy, refresh } = useOrder(id);
  const [announcement, setAnnouncement] = useState({ id: 0, text: "" });
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stageChange = useStageChange({ busy, refresh, fallbackFocus: headingRef });
  const announce = useCallback((text: string) => {
    // A new id makes screen readers repeat a message that has not changed.
    setAnnouncement(({ id: previous }) => ({ id: previous + 1, text }));
  }, []);
  const order = orderRead?.data?.order;
  const notFound = orderRead?.status === 404 || orderRead?.status === 400;
  const failed = orderRead !== null && !order && !notFound;
  const rejected = order?.flag === "REJECTED";
  // The main action comes last, on the right.
  const moves = order && !inconsistent ? allowedMoves(order.stage, order.heldFrom, rejected).reverse() : [];
  const held = order?.stage === ON_HOLD;
  // Null unless a customer hold ran out. Nobody saved that rejection, so its date is worked out.
  const ranOut = order && rejected && order.stage !== REJECTED ? ranOutOn(order.dueDate) : null;
  const since = order && (ranOut ?? order.stageSince);

  function retry() {
    stageChange.reload();
    // The button disappears when used.
    headingRef.current?.focus();
  }

  return (
    <div className={detail.page}>
      <div className={detail.bar}>
        <nav aria-label="Breadcrumb" className={detail.crumbs}>
          <Link href="/ops">Orders</Link>
          {order && <><span aria-hidden="true">/</span><span aria-current="page">#{order.reference}</span></>}
        </nav>
        <OrderPager id={id} />
        <div className={detail.saved}>{stageChange.notice}</div>
      </div>
      <div className={detail.top}>
        {order ? (
          <div className={detail.heading}>
            <CopyReference reference={order.reference} announce={announce}>
              <h1 ref={headingRef} tabIndex={-1}>
                #{order.reference}: {SERVICE_TITLES[order.service]}
              </h1>
            </CopyReference>
            {order.duplicateOf && (
              <Link className={detail.duplicate} href={`/ops/orders/${order.duplicateOf.id}`}>
                Possible duplicate of #{order.duplicateOf.reference}
              </Link>
            )}
          </div>
        ) : (
          <h1 ref={headingRef} tabIndex={-1}>{notFound ? "Order not found" : "Order details"}</h1>
        )}
        <span className="visually-hidden" aria-live="polite">
          <span key={announcement.id}>{announcement.text}</span>
        </span>
        {order && moves.length > 0 && (
          <div className={detail.actions}>
            {moves.map((move) => (
              <button
                key={move.action}
                type="button"
                className={move.action === "hold" || move.action === "reject" ? "button-secondary" : "button-primary"}
                data-tone={move.action === "reject" ? "danger" : undefined}
                // Locked while the saved stage is being checked. It keeps its focus.
                aria-disabled={busy}
                onClick={() => {
                  if (!busy) stageChange.choose(order, move);
                }}
              >
                {moveLabel(move)}
              </button>
            ))}
          </div>
        )}
      </div>
      {stageChange.dialog}

      {!orderRead && (
        <div className={styles.panel}>
          <p className={styles.message} role="status">Loading order…</p>
        </div>
      )}
      {notFound && (
        <div className={styles.panel}>
          <p className={styles.message}>
            There’s no order at this address. Go back to all orders and open it from the list.
          </p>
        </div>
      )}
      {failed && (
        <div className={styles.panel}>
          <div className={`${styles.message} ${styles.error}`} role="alert">
            <p>We couldn’t load this order. Check that the app is running, then try again.</p>
            <button type="button" className="button-primary" onClick={retry}>
              Retry
            </button>
          </div>
        </div>
      )}
      {inconsistent && (
        <div className={styles.panel}>
          <div className={styles.message} role="alert">
            <p>
              This order was updated while you were viewing it. Please refresh to see the
              latest information.
            </p>
            <button type="button" className="button-primary" onClick={retry}>
              Refresh
            </button>
          </div>
        </div>
      )}

      {order && !inconsistent && (
        <div className={detail.layout} data-held={held} aria-busy={busy}>
          <section className={detail.progress} aria-labelledby="stage-heading">
            <div className={detail.status}>
              <h2 id="stage-heading">Order progress :</h2>
              <span className={detail.chip} data-held={held} data-rejected={rejected}>
                <span className="visually-hidden">Current status: </span>
                {statusLabel(order)}
              </span>
              {since && <p>Since <time dateTime={since}>{formatShortDate(since)}</time></p>}
            </div>
            {(held || rejected) && (
              <p className={detail.hold} data-rejected={rejected}>
                <Icon name="alert" size={28} weight={1.7} />
                <span>
                  <strong>{ranOut ? "Not fixed by the due date:" : rejected ? "Rejection reason:" : "Hold reason:"}</strong>{" "}
                  {order.rejectReason ?? order.holdReason ?? "Reason unavailable"}
                </span>
                <span className={detail.type}>
                  {held ? HOLD_REASON_LABELS[order.holdReasonType ?? "INTERNAL"] : "Shown to customer"}
                </span>
              </p>
            )}
            <div className={detail.steps}>
              <ProgressSteps variant="staff" stage={order.stage} heldFrom={order.heldFrom} rejected={rejected} />
            </div>
          </section>

          <section className={detail.card} aria-labelledby="details-heading">
            <h2 id="details-heading">Order details</h2>
            <dl>
              <div><dt>Customer</dt><dd className={detail.name}>{order.customerName}</dd></div>
              <div><dt>Email</dt><dd>{order.email}</dd></div>
            </dl>
            <dl>
              <div><dt>Received</dt><dd><DateValue date={order.receivedOn} /></dd></div>
              <div>
                <dt>Due date</dt>
                <dd>
                  <DateValue date={order.dueDate} />
                  <span className={styles.badge} data-tone={order.flag}>{FLAG_LABELS[order.flag]}</span>
                </dd>
              </div>
              <div>
                <dt>Needed by</dt>
                <dd>{order.neededBy ? <DateValue date={order.neededBy} /> : "Not specified"}</dd>
              </div>
            </dl>
          </section>

          <OrderHistory
            orderId={order.id}
            receivedOn={order.receivedOn}
            ranOutOn={ranOut}
            events={history?.data?.events}
            busy={busy}
            failed={history !== null && !history.data}
            onRetry={stageChange.reload}
          />
        </div>
      )}
    </div>
  );
}

function DateValue({ date }: { date: string }) {
  return <time dateTime={date}>{formatDate(date)}</time>;
}
