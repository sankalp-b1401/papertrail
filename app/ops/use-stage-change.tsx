"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { STAGE_LABELS } from "../../lib/labels";
import type { Move } from "../../lib/moves";
import type { OrderListItem } from "../../lib/order-list";
import { ChangeDialog } from "./change-dialog";
import styles from "./ops.module.css";

type Options = {
  busy: boolean;
  refresh: () => void;
  /** Gets the focus if the control that opened the dialog is gone afterwards. */
  fallbackFocus: RefObject<HTMLElement | null>;
};

/** The confirm, save and refresh steps shared by the list and details pages. */
export function useStageChange({ busy, refresh, fallbackFocus }: Options) {
  const [pending, setPending] = useState<{ order: OrderListItem; move: Move } | null>(null);
  const [notice, setNotice] = useState<{ tone: "saved" | "problem" | "unsure"; text: string } | null>(null);
  const refreshing = useRef(false);

  function reload() {
    refreshing.current = true;
    refresh();
  }

  useEffect(() => {
    if (busy || !refreshing.current) return;
    refreshing.current = false;
    // The browser drops focus to the body when the focused control disappears.
    if (document.activeElement === document.body) fallbackFocus.current?.focus();
  }, [busy, fallbackFocus]);

  return {
    choose(order: OrderListItem, move: Move) {
      setNotice(null);
      setPending({ order, move });
    },
    clearNotice: () => setNotice(null),
    /** Reads the saved data again. It never repeats a change. */
    reload,
    notice: (
      <div aria-live="polite">
        {notice && (
          <p className={styles.notice} data-tone={notice.tone}>
            {notice.text}
          </p>
        )}
      </div>
    ),
    dialog: pending && (
      <ChangeDialog
        order={pending.order}
        move={pending.move}
        onDismiss={(outcomeUnknown) => {
          setPending(null);
          if (outcomeUnknown) reload();
        }}
        onSaved={() => {
          setPending(null);
          setNotice({
            tone: "saved",
            // Says what was done, not what the stage is, which others can change.
            text: `Saved. ${pending.order.reference} moved from ${STAGE_LABELS[pending.order.stage]} to ${STAGE_LABELS[pending.move.toStage]}.`,
          });
          reload();
        }}
        onRejected={(text, outcomeUnknown) => {
          setPending(null);
          setNotice({ tone: outcomeUnknown ? "unsure" : "problem", text });
          reload();
        }}
      />
    ),
  };
}
