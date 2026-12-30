"use client";

import { useRef, useState } from "react";
import { type Flag, FLAGS } from "../../lib/calendar";
import { FLAG_LABELS } from "../../lib/labels";
import { Icon } from "../ui-icon";
import styles from "./ops.module.css";

type Props = { selected: Flag[]; onToggle: (flag: Flag) => void };

/** A dropdown that stays open while several deadlines are switched on or off. */
export function DeadlineFilter({ selected, onToggle }: Props) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const summary = FLAGS.filter((flag) => selected.includes(flag))
    .map((flag) => FLAG_LABELS[flag])
    .join(", ");

  return (
    <div
      className={styles.deadlines}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        setOpen(false);
        buttonRef.current?.focus();
      }}
    >
      <button ref={buttonRef} type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="visually-hidden">Deadline: </span>
        <span className={styles.chosen}>{summary || "All deadlines"}</span>
        <Icon name="down" size={28} weight={2.2} />
      </button>
      {open && (
        // Focusable, so that pressing a label does not count as leaving the menu.
        <div className={styles.choices} role="group" aria-label="Deadlines" tabIndex={-1}>
          {FLAGS.map((flag) => (
            <label key={flag}>
              <input type="checkbox" checked={selected.includes(flag)} onChange={() => onToggle(flag)} />
              <span className={styles.deadline} data-tone={flag}>{FLAG_LABELS[flag]}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
