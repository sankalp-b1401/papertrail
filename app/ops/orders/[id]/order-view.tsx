"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { FLAG_LABELS, formatDate, SERVICE_LABELS, STAGE_LABELS } from "../../../../lib/labels";
import type { OrderDetails } from "../../../../lib/order-details";
import { ON_HOLD, STAGES } from "../../../../lib/orders";
import { Icon } from "../../../ui-icon";
import { CopyReference } from "../../copy-reference";
import { OrderHistory } from "./order-history";
import detail from "./order.module.css";
import styles from "../../ops.module.css";
import { StageMenu } from "../../stage-menu";
import { useStageChange } from "../../use-stage-change";
import { useOrder } from "./use-order";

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

  function retry() {
    stageChange.reload();
    // The button disappears when used.
    headingRef.current?.focus();
  }

  return (
    <>
      <Link href="/ops" className={styles.back}>
        <Icon name="back" size={18} /> All orders
      </Link>
      <span className="visually-hidden" aria-live="polite">
        <span key={announcement.id}>{announcement.text}</span>
      </span>

      {order ? (
        <div className={detail.identity}>
          <div className={styles.orderTitle}>
            <CopyReference reference={order.reference} announce={announce}>
              <h1 ref={headingRef} tabIndex={-1}>{order.reference}</h1>
            </CopyReference>
            {!inconsistent && (
              <span className={styles.badge} data-tone={order.flag}>
                <Icon name={order.flag} size={15} />{FLAG_LABELS[order.flag]}
              </span>
            )}
          </div>
          <p className={detail.service}>
            <Icon name={order.service} size={19} /> {SERVICE_LABELS[order.service]}
          </p>
        </div>
      ) : (
        <div className={styles.orderTitle}>
          <h1 ref={headingRef} tabIndex={-1}>
            {notFound ? "Order not found" : "Order details"}
          </h1>
        </div>
      )}
      {stageChange.notice}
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
        <div className={detail.layout} aria-busy={busy}>
          <section className={detail.progress} aria-labelledby="stage-heading">
            <div className={detail.status}>
              <div>
                <p className={detail.eyebrow}>Current stage</p>
                <h2 id="stage-heading">{STAGE_LABELS[order.stage]}</h2>
                <p className={detail.since}>Since <DateValue date={order.stageSince} /></p>
              </div>
              <StageMenu
                order={order}
                showActionLabel
                disabled={busy}
                onChoose={(move) => stageChange.choose(order, move)}
              />
            </div>
            <Progress order={order} />
            {order.stage === ON_HOLD && (
              <div className={detail.hold}>
                <div>
                  <strong>Held from</strong>
                  <p>{order.heldFrom ? STAGE_LABELS[order.heldFrom] : "Unknown"}</p>
                </div>
                <div>
                  <strong>Reason for hold</strong>
                  <p>{order.holdReason ?? "Reason unavailable"}</p>
                </div>
              </div>
            )}
          </section>

          <section className={detail.card} aria-labelledby="dates-heading">
            <h2 id="dates-heading"><Icon name="calendar" /> Key dates</h2>
            <dl className={detail.dates}>
              <div>
                <dt>Received</dt>
                <dd><DateValue date={order.receivedOn} /></dd>
              </div>
              <div>
                <dt>Service due date</dt>
                <dd><DateValue date={order.dueDate} /></dd>
              </div>
              <div>
                <dt>Customer needs it by</dt>
                <dd>{order.neededBy ? <DateValue date={order.neededBy} /> : (
                  <span className={detail.missing}>No date given</span>
                )}</dd>
              </div>
            </dl>
          </section>

          <section className={detail.card} aria-labelledby="customer-heading">
            <h2 id="customer-heading"><Icon name="person" /> Customer</h2>
            <div className={detail.customer}>
              <span aria-hidden="true" className={detail.avatar}>
                {order.customerName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
              </span>
              <div>
                <strong>{order.customerName}</strong>
                <p>{order.email}</p>
              </div>
            </div>
          </section>

          <OrderHistory
            orderId={order.id}
            events={history?.data?.events}
            busy={busy}
            failed={history !== null && !history.data}
            onRetry={stageChange.reload}
          />
        </div>
      )}
    </>
  );
}

function DateValue({ date }: { date: string }) {
  return <time dateTime={date}>{formatDate(date)}</time>;
}

// The position comes from the order itself, including for imports with no events.
function Progress({ order }: { order: OrderDetails }) {
  const held = order.stage === ON_HOLD;
  const position = STAGES.findIndex((stage) => stage === (held ? order.heldFrom : order.stage));
  if (position < 0) return null;

  return (
    <ol className={detail.steps} aria-label="Order progress">
      {STAGES.map((stage, index) => {
        const current = index === position;
        const done = index < position || order.stage === "DELIVERED";
        const paused = current && held;
        return (
          <li key={stage} aria-current={current ? "step" : undefined} data-done={done}>
            <span className={detail.marker} aria-hidden="true">
              {done ? <Icon name="check" size={17} /> : paused ? <Icon name="pause" size={16} /> : index + 1}
            </span>
            <span>
              {STAGE_LABELS[stage]}
              {paused && <span className="visually-hidden"> (paused)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
