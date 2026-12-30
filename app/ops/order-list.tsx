"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Flag } from "../../lib/calendar";
import { FLAG_LABELS, formatDate, SERVICE_LABELS, STAGE_LABELS } from "../../lib/labels";
import type { OrderListItem, OrderListResponse } from "../../lib/order-list";
import { normalizeReference, ON_HOLD, type Stage, STORED_STAGES } from "../../lib/orders";
import { Icon } from "../ui-icon";
import { CopyReference } from "./copy-reference";
import { DeadlineFilter } from "./deadline-filter";
import styles from "./ops.module.css";
import { StageMenu } from "./stage-menu";
import { useSavedData } from "./use-saved-data";
import { useStageChange } from "./use-stage-change";

const PAGE_SIZE = 8;

type Filters = { flags: Flag[]; stage: Stage | ""; search: string };
const NO_FILTERS: Filters = { flags: [], stage: "", search: "" };

function matches(order: OrderListItem, { flags, stage, search }: Filters) {
  return (
    (!stage || order.stage === stage) &&
    (flags.length === 0 || flags.includes(order.flag)) &&
    order.reference.includes(normalizeReference(search))
  );
}

/** Earliest due date first. A delivered order needs no more work, so it goes last. */
function byPriority(a: OrderListItem, b: OrderListItem) {
  const delivered = Number(a.flag === "DELIVERED") - Number(b.flag === "DELIVERED");
  return delivered || a.dueDate.localeCompare(b.dueDate);
}

export function OrderList() {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [priorityFirst, setPriorityFirst] = useState(false);
  const [chosenPage, setPage] = useState(1);
  const [announcement, setAnnouncement] = useState({ id: 0, text: "" });
  const resultsRef = useRef<HTMLElement>(null);
  const summaryRef = useRef<HTMLSpanElement>(null);

  // One read of every order, so each tab can show its count.
  const { data, busy, failed, refresh } = useSavedData<OrderListResponse>("/api/orders");
  const stageChange = useStageChange({ busy, refresh, fallbackFocus: summaryRef });
  const all = data?.orders;
  const orders = all?.filter((order) => matches(order, filters));
  // Otherwise the list keeps the order it arrived in.
  if (priorityFirst) orders?.sort(byPriority);

  const pageCount = Math.max(1, Math.ceil((orders?.length ?? 0) / PAGE_SIZE));
  // A change can shorten the list while its last page is open.
  const page = Math.min(chosenPage, pageCount);
  const first = (page - 1) * PAGE_SIZE;
  const visible = orders?.slice(first, first + PAGE_SIZE);
  const { flags, stage } = filters;

  function flagTab(flag: Flag) {
    return {
      label: FLAG_LABELS[flag],
      count: all?.filter((order) => order.flag === flag).length,
      pressed: flags.includes(flag),
      choose: () => toggleFlag(flag),
    };
  }

  const tabs = [
    {
      label: "All",
      count: all?.length,
      pressed: flags.length === 0 && !stage,
      choose: () => show({ flags: [], stage: "" }),
    },
    flagTab("LATE"),
    flagTab("AT_RISK"),
    {
      label: STAGE_LABELS[ON_HOLD],
      count: all?.filter((order) => order.stage === ON_HOLD).length,
      pressed: stage === ON_HOLD,
      choose: () => show({ stage: stage === ON_HOLD ? "" : ON_HOLD }),
    },
    flagTab("DELIVERED"),
  ];

  function show(change: Partial<Filters>) {
    setFilters({ ...filters, ...change });
    setPage(1);
    stageChange.clearNotice();
  }

  function announce(text: string) {
    // A new id makes screen readers repeat a message that has not changed.
    setAnnouncement(({ id }) => ({ id: id + 1, text }));
  }

  function toggleFlag(flag: Flag) {
    show({
      flags: flags.includes(flag) ? flags.filter((value) => value !== flag) : [...flags, flag],
    });
  }

  function goTo(nextPage: number) {
    if (nextPage >= 1 && nextPage <= pageCount) setPage(nextPage);
  }

  let summary = "Loading orders…";
  if (failed) summary = "Orders unavailable";
  if (orders && visible) {
    const range = visible.length > 1 ? `${first + 1}–${first + visible.length}` : `${first + 1}`;
    summary = orders.length === 0
      ? "0 orders"
      : `${range} of ${orders.length} ${orders.length === 1 ? "order" : "orders"}`;
  }

  return (
    <>
      <div className={styles.title}>
        <h1>Orders</h1>
        <button
          type="button"
          className="button-primary"
          aria-pressed={priorityFirst}
          title={priorityFirst ? "Back to the regular order" : "Sort by the earliest due date"}
          onClick={() => {
            setPriorityFirst(!priorityFirst);
            setPage(1);
          }}
        >
          <Icon name="priorities" size={38} weight={1.6} /> Today’s priorities
        </button>
      </div>

      {stageChange.notice}
      {stageChange.dialog}

      <div className={`${styles.panel} ${styles.list}`}>
        <div className={styles.tabs} role="group" aria-label="Show orders">
          {tabs.map(({ label, count, pressed, choose }) => (
            <button key={label} type="button" aria-pressed={pressed} onClick={choose}>
              {label}
              <span>{count ?? "–"}</span>
            </button>
          ))}
        </div>

        <div className={styles.filters}>
          <label>
            <Icon name="search" size={34} weight={2} />
            <span className="visually-hidden">Search orders</span>
            <input
              type="search"
              placeholder="Search by reference"
              autoComplete="off"
              value={filters.search}
              onChange={(event) => show({ search: event.target.value })}
            />
          </label>
          <label>
            <span className="visually-hidden">Stage</span>
            <select
              value={stage}
              onChange={(event) => show({ stage: event.target.value as Stage | "" })}
            >
              <option value="">All stages</option>
              {STORED_STAGES.map((value) => (
                <option key={value} value={value}>{STAGE_LABELS[value]}</option>
              ))}
            </select>
            <Icon name="down" size={28} weight={2.2} />
          </label>
          <DeadlineFilter selected={flags} onToggle={toggleFlag} />
        </div>

        <span className="visually-hidden" aria-live="polite">
          <span key={announcement.id}>{announcement.text}</span>
        </span>

        {/* Retry and the empty state's button disappear when used, so focus moves here. */}
        <section ref={resultsRef} tabIndex={-1} aria-label="Order list" aria-busy={busy}>
          {busy && !orders && <p className={styles.message}>Loading orders…</p>}

          {failed && (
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

          {visible?.length === 0 && (
            <div className={styles.message}>
              <p>No orders match these filters.</p>
              <button
                type="button"
                className="button-primary"
                onClick={() => {
                  show(NO_FILTERS);
                  resultsRef.current?.focus();
                }}
              >
                Clear filters
              </button>
            </div>
          )}

          {visible && visible.length > 0 && (
            // The roles keep it a table for screen readers when CSS shows cards.
            <table role="table" className={styles.table}>
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">Reference</th>
                  <th role="columnheader" scope="col">Service</th>
                  <th role="columnheader" scope="col">Stage</th>
                  <th role="columnheader" scope="col" aria-sort={priorityFirst ? "ascending" : undefined}>
                    <span className={styles.sorted}>
                      Due date {priorityFirst && <Icon name="up" size={24} weight={2} />}
                    </span>
                  </th>
                  <th role="columnheader" scope="col">Deadline</th>
                  <th role="columnheader" scope="col"><span className="visually-hidden">Open</span></th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {visible.map((order) => (
                  <tr key={order.id} role="row">
                    <th role="rowheader" scope="row">
                      <CopyReference reference={order.reference} announce={announce}>
                        <Link href={`/ops/orders/${order.id}`}>{order.reference}</Link>
                      </CopyReference>
                    </th>
                    <td role="cell" data-label="Service">{SERVICE_LABELS[order.service]}</td>
                    <td role="cell" data-label="Stage">
                      <StageMenu order={order} onChoose={(move) => stageChange.choose(order, move)} />
                    </td>
                    <td role="cell" data-label="Due date" className={styles.date}>
                      {formatDate(order.dueDate)}
                    </td>
                    <td role="cell" data-label="Deadline">
                      <span className={styles.deadline} data-tone={order.flag}>{FLAG_LABELS[order.flag]}</span>
                    </td>
                    <td role="cell">
                      <Link className={styles.open} href={`/ops/orders/${order.id}`} aria-label={`Open ${order.reference}`}>
                        <Icon name="right" size={28} weight={2.2} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <div className={styles.footer}>
          <span ref={summaryRef} role="status" tabIndex={-1}>{summary}</span>
          {pageCount > 1 && (
            <nav className={styles.pages} aria-label="Pages">
              <button type="button" aria-label="Previous page" aria-disabled={page === 1} onClick={() => goTo(page - 1)}>
                <Icon name="left" size={24} weight={2.2} />
              </button>
              {Array.from({ length: pageCount }, (_, index) => index + 1).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`Page ${value}`}
                  aria-current={value === page ? "page" : undefined}
                  onClick={() => goTo(value)}
                >
                  {value}
                </button>
              ))}
              <button type="button" aria-label="Next page" aria-disabled={page === pageCount} onClick={() => goTo(page + 1)}>
                <Icon name="right" size={24} weight={2.2} />
              </button>
            </nav>
          )}
        </div>
      </div>
    </>
  );
}
