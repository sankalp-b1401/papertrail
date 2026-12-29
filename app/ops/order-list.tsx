"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FLAGS, type Flag } from "../../lib/calendar";
import {
  FLAG_LABELS,
  formatDate,
  formatLongDate,
  SERVICE_LABELS,
  STAGE_LABELS,
} from "../../lib/labels";
import type { Move } from "../../lib/moves";
import type { OrderListResponse } from "../../lib/order-list";
import { type Stage, STORED_STAGES } from "../../lib/orders";
import { Icon } from "../ui-icon";
import { CopyReference } from "./copy-reference";
import styles from "./ops.module.css";
import { StageCell } from "./stage-cell";

type Loaded = { request: string; data: OrderListResponse | null };

export function OrderList() {
  const [stage, setStage] = useState<Stage | "">("");
  const [flag, setFlag] = useState<Flag | "">("");
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [today, setToday] = useState<string | null>(null);
  // Unsaved previews by order id. They live only here and are never sent.
  const [previews, setPreviews] = useState<Record<string, Move>>({});
  const [announcement, setAnnouncement] = useState({ id: 0, text: "" });
  const resultsRef = useRef<HTMLElement>(null);

  const query = new URLSearchParams();
  if (stage) query.set("stage", stage);
  // Keep all flags for this stage so each filter can show its count.
  const url = `/api/orders${query.size > 0 ? `?${query}` : ""}`;
  const request = `${attempt} ${url}`;

  useEffect(() => {
    // Aborting on cleanup stops a slow, older answer replacing a newer one.
    const controller = new AbortController();
    async function load() {
      let data: OrderListResponse | null = null;
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (response.ok) data = await response.json();
      } catch {
        // Shown as an error below, unless this request was replaced.
      }
      if (controller.signal.aborted) return;
      setLoaded({ request, data });
      if (data) setToday(data.today);
    }
    load();
    return () => controller.abort();
  }, [request, url]);

  const announce = useCallback((text: string) => {
    // A new id makes screen readers repeat a message that has not changed.
    setAnnouncement(({ id }) => ({ id: id + 1, text }));
  }, []);

  function showFilters(nextStage: Stage | "", nextFlag: Flag | "") {
    if (stage === nextStage && flag === nextFlag) return;
    setStage(nextStage);
    setFlag(nextFlag);
    setPreviews({});
  }

  function setPreview(orderId: string, move: Move | null) {
    setPreviews(({ [orderId]: _previous, ...others }) =>
      move ? { ...others, [orderId]: move } : others,
    );
  }

  // Anything loaded for other filters counts as still loading.
  const current = loaded?.request === request ? loaded : null;
  const rows = current?.data?.orders;
  const orders = flag ? rows?.filter((row) => row.flag === flag) : rows;

  function refresh() {
    setPreviews({});
    setAttempt((value) => value + 1);
  }
  let summary = "Loading orders…";
  if (current) summary = "Orders unavailable";
  if (orders) summary = `${orders.length} ${orders.length === 1 ? "order" : "orders"}`;

  return (
    <>
      <div className={styles.title}>
        <h1>Orders</h1>
        {today && (
          <time dateTime={today}>
            <Icon name="calendar" size={18} /> {formatLongDate(today)}
          </time>
        )}
      </div>

      <div className={styles.flags} role="group" aria-label="Filter by flag">
        {(["", ...FLAGS] as const).map((value) => (
          <button
            key={value}
            type="button"
            data-tone={value}
            aria-pressed={value === flag}
            onClick={() => showFilters(stage, value)}
          >
            <span className={styles.symbol}><Icon name={value || "all"} size={23} /></span>
            <span>{value ? FLAG_LABELS[value] : stage ? "All flags" : "All orders"}</span>
            <strong>{rows?.filter((row) => !value || row.flag === value).length ?? "–"}</strong>
          </button>
        ))}
      </div>

      <div className={styles.panel}>
        <div className={styles.filters}>
          <label className={styles.select}>
            <Icon name="filter" />
            <span className="visually-hidden">Stage</span>
            <select
              id="stage-filter"
              value={stage}
              onChange={(event) => showFilters(event.target.value as Stage | "", flag)}
            >
              <option value="">All stages</option>
              {STORED_STAGES.map((value) => (
                <option key={value} value={value}>{STAGE_LABELS[value]}</option>
              ))}
            </select>
            <Icon name="down" size={17} />
          </label>
          <button
            type="button"
            className="button-text"
            disabled={!stage && !flag}
            onClick={() => showFilters("", "")}
          >
            Clear filters
          </button>
          <span role="status">{summary}</span>
          <button type="button" className={styles.refresh} onClick={refresh}
            disabled={!current} aria-label="Refresh orders" title="Refresh orders">
            <Icon name="refresh" />
          </button>
        </div>

        <span className="visually-hidden" aria-live="polite">
          <span key={announcement.id}>{announcement.text}</span>
        </span>

        {/* Retry and the empty state's button disappear when used, so focus moves here. */}
        <section
          ref={resultsRef}
          tabIndex={-1}
          aria-label="Order list"
          aria-busy={!current}
        >
          {!current && <p className={styles.message}>Loading orders…</p>}

          {current && !orders && (
            <div className={`${styles.message} ${styles.error}`} role="alert">
              <p>We couldn’t load the orders. Check that the app is running, then try again.</p>
              <button
                type="button"
                className="button-primary"
                onClick={() => {
                  refresh();
                  resultsRef.current?.focus();
                }}
              >
                Retry
              </button>
            </div>
          )}

          {orders?.length === 0 && (
            <div className={styles.message}>
              <p>No orders match these filters.</p>
              <button
                type="button"
                className="button-primary"
                onClick={() => {
                  showFilters("", "");
                  resultsRef.current?.focus();
                }}
              >
                Clear filters
              </button>
            </div>
          )}

          {orders && orders.length > 0 && (
            // The roles keep it a table for screen readers when CSS shows cards.
            <table role="table" className={styles.table}>
              <thead role="rowgroup">
                <tr role="row">
                  {["Order reference", "Service", "Stage", "Due date", "Flag"].map(
                    (heading) => (
                      <th key={heading} role="columnheader" scope="col">
                        {heading}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody role="rowgroup">
                {orders.map((order) => (
                  <tr key={order.id} role="row" data-tone={order.flag}>
                    <th role="rowheader" scope="row" data-label="Order reference">
                      <CopyReference reference={order.reference} announce={announce} />
                    </th>
                    <td role="cell" data-label="Service">
                      <span className={styles.service}>
                        <Icon name={order.service} size={18} />{SERVICE_LABELS[order.service]}
                      </span>
                    </td>
                    <td role="cell" data-label="Stage">
                      <StageCell
                        order={order}
                        preview={previews[order.id] ?? null}
                        onPreview={(move) => setPreview(order.id, move)}
                        announce={announce}
                      />
                    </td>
                    <td role="cell" data-label="Due date" className={styles.date}>
                      {formatDate(order.dueDate)}
                    </td>
                    <td role="cell" data-label="Flag">
                      <span className={styles.badge} data-tone={order.flag}>
                        <Icon name={order.flag} size={15} />{FLAG_LABELS[order.flag]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}
