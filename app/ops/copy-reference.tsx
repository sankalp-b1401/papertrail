"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./ops.module.css";

type Props = {
  reference: string;
  announce: (text: string) => void;
  /** The visible reference, as a link or a heading. */
  children: ReactNode;
};

export function CopyReference({ reference, announce, children }: Props) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state === "manual") inputRef.current?.select();
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      // The clipboard is missing or blocked in some browsers and settings.
      await navigator.clipboard.writeText(reference);
      setState("copied");
      announce(`Copied ${reference}`);
    } catch {
      setState("manual");
    }
  }

  function closeManual() {
    setState("idle");
    buttonRef.current?.focus();
  }

  return (
    <div>
      <div className={styles.reference}>
        {children}
        <button
          ref={buttonRef}
          type="button"
          className={styles.iconButton}
          aria-label={`Copy ${reference}`}
          data-copied={state === "copied"}
          onClick={copy}
        >
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            {state === "copied" ? (
              <path d="M4 10.5l4 4 8-9" />
            ) : (
              <path d="M7 7h9v10H7zM13 7V3H4v10h3" />
            )}
          </svg>
        </button>
      </div>
      {state === "manual" && (
        <div className={styles.manualCopy}>
          <label>
            Copying was blocked. Copy it from here:
            <input
              ref={inputRef}
              readOnly
              value={reference}
              onKeyDown={(event) => {
                if (event.key === "Escape") closeManual();
              }}
            />
          </label>
          <button type="button" className="button-text" onClick={closeManual}>
            Close
          </button>
        </div>
      )}
    </div>
  );
}
