"use client";

import { useRef } from "react";
import { STAGE_LABELS } from "../lib/labels";
import type { PublicStage } from "../lib/public-status";
import { STAGES } from "../lib/orders";
import styles from "./help.module.css";
import { Icon } from "./ui-icon";

const MEANINGS: Record<PublicStage, string> = {
  RECEIVED: "We have your order.",
  DOCS_CHECKED: "We’ve checked the documents you sent.",
  SUBMITTED: "We’ve submitted your application.",
  ISSUED: "Your document has been issued.",
  DELIVERED: "Your document has been delivered.",
};

/** Help for customers. It leaves out holds, which only the team knows about. */
export function Help() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button type="button" className={styles.open} aria-haspopup="dialog" onClick={() => dialogRef.current?.showModal()}>
        <Icon name="help" size={41} weight={1.7} /> Need help?
      </button>
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby="help-title"
        onClick={(event) => {
          // Only the backdrop reports the dialog itself. The content fills the rest.
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className={styles.content}>
          <div className={styles.head}>
            <h2 id="help-title">How can we help?</h2>
            <button type="button" aria-label="Close" onClick={() => dialogRef.current?.close()}>
              <Icon name="close" size={36} weight={1.9} />
            </button>
          </div>

          <h3>How do I track my order?</h3>
          <p>Choose “Track my order”, then enter your order reference and email address.</p>

          <h3>Where is my order reference?</h3>
          <p>It’s in your confirmation email. It starts with PT, followed by a number, like PT-1001.</p>

          <h3>Why can’t you find my order?</h3>
          <p>
            Both details must match the same order. Check the reference for typing mistakes, and use
            the email address you gave when you ordered.
          </p>

          <h3>What does each stage mean?</h3>
          <dl>
            {STAGES.map((stage) => (
              <div key={stage}>
                <dt>{STAGE_LABELS[stage]}</dt>
                <dd>{MEANINGS[stage]}</dd>
              </div>
            ))}
          </dl>
        </div>
      </dialog>
    </>
  );
}
