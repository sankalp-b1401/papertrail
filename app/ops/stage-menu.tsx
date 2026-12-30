"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { STAGE_LABELS, statusLabel } from "../../lib/labels";
import { allowedMoves, type Move } from "../../lib/moves";
import type { OrderListItem } from "../../lib/order-list";
import styles from "./ops.module.css";

type Props = {
  order: OrderListItem;
  onChoose: (move: Move) => void;
};

function moveLabel({ action, toStage }: Move) {
  if (action === "hold") return "Put on hold";
  if (action === "reject") return "Reject order";
  if (action === "resume") return `Resume to ${STAGE_LABELS[toStage]}`;
  return STAGE_LABELS[toStage];
}

/** Shows the saved stage and, unless it is final, a menu of allowed moves. */
export function StageMenu({ order, onChoose }: Props) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const label = statusLabel(order);
  const moves = allowedMoves(order.stage, order.heldFrom, order.flag === "REJECTED");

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
    // The dialog returns focus to whatever had it when the dialog opened.
    triggerRef.current?.focus();
    onChoose(move);
  }

  if (moves.length === 0) return <span>{label}</span>;

  return (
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
        aria-label={`${label}, change stage for ${order.reference}`}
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
        {label}
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          <path d="M5 8l5 5 5-5" />
        </svg>
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`Change stage for ${order.reference}`}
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
  );
}
