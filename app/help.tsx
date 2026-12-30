"use client";

import { useId, useRef, type ReactNode } from "react";
import styles from "./help.module.css";
import { Icon } from "./ui-icon";

type Props = {
  /** The words on the button. */
  label?: string;
  /** The heading of the panel. */
  title?: string;
  wide?: boolean;
  children: ReactNode;
};

/** A help button and its panel. Each page passes its own content. */
export function Help({ label = "Need help?", title = "How can we help?", wide = false, children }: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button type="button" className={styles.open} aria-haspopup="dialog" onClick={() => dialogRef.current?.showModal()}>
        <Icon name="help" size={41} weight={1.7} /> {label}
      </button>
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        data-wide={wide}
        aria-labelledby={titleId}
        onClick={(event) => {
          // Only the backdrop reports the dialog itself. The content fills the rest.
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className={styles.content}>
          <div className={styles.head}>
            <h2 id={titleId}>{title}</h2>
            <button type="button" aria-label="Close" onClick={() => dialogRef.current?.close()}>
              <Icon name="close" size={36} weight={1.9} />
            </button>
          </div>

          {children}
        </div>
      </dialog>
    </>
  );
}
