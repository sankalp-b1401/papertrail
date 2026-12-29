"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { STAGE_LABELS } from "../../lib/labels";
import { allowedMoves, type Move } from "../../lib/moves";
import type { OrderListItem } from "../../lib/order-list";
import styles from "./ops.module.css";

type Props = {
  order: OrderListItem;
  preview: Move | null;
  onPreview: (move: Move | null) => void;
  announce: (text: string) => void;
};

function moveLabel({ action, toStage }: Move) {
  if (action === "hold") return "Put on hold";
  if (action === "resume") return `Resume to ${STAGE_LABELS[toStage]}`;
  return STAGE_LABELS[toStage];
}

export function StageCell({ order, preview, onPreview, announce }: Props) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const label = STAGE_LABELS[order.stage];
  // Always worked out from the saved stage, so previews cannot build on others.
  const moves = allowedMoves(order.stage, order.heldFrom);

  function menuItems() {
    return [
      ...(menuRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? []),
    ];
  }

  useEffect(() => {
    if (open) menuItems()[0]?.focus();
  }, [open]);

  function onMenuKeyDown(event: KeyboardEvent) {
    const items = menuItems();
    const index = items.findIndex((item) => item === document.activeElement);
    const target = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key];

    if (target !== undefined) {
      event.preventDefault();
      items[target].focus();
    } else if (event.key === "Escape") {
      setOpen(false);
      triggerRef.current?.focus();
    }
  }

  function choose(move: Move) {
    setOpen(false);
    onPreview(move);
    announce(
      `${order.reference} preview, not saved: ${STAGE_LABELS[move.toStage]}`,
    );
    triggerRef.current?.focus();
  }

  function discard() {
    onPreview(null);
    announce(`${order.reference} preview discarded`);
    triggerRef.current?.focus();
  }

  const badge = (
    <span className={styles.stage} data-tone={order.stage}>
      {label}
    </span>
  );
  if (moves.length === 0) {
    return <div className={styles.stageText}>{badge}</div>;
  }

  return (
    <div>
      <div
        className={styles.menuAnchor}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
      >
        <button
          ref={triggerRef}
          type="button"
          className={styles.stageButton}
          aria-label={`${label}, preview a change for ${order.reference}`}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
            }
          }}
        >
          {badge}
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
            <path d="M5 8l5 5 5-5" />
          </svg>
        </button>
        {open && (
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Preview a change for ${order.reference}`}
            className={styles.menu}
            onKeyDown={onMenuKeyDown}
          >
            {moves.map((move) => (
              <button
                key={move.action}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => choose(move)}
              >
                {moveLabel(move)}
              </button>
            ))}
          </div>
        )}
      </div>
      {preview && (
        <div className={styles.preview}>
          <span>
            <span className={styles.previewHint}>Preview · unsaved</span>
            {STAGE_LABELS[preview.toStage]}
          </span>
          <button
            type="button"
            className="button-text"
            aria-label={`Discard preview for ${order.reference}`}
            onClick={discard}
          >
            Discard
          </button>
        </div>
      )}
    </div>
  );
}
