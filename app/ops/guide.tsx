"use client";

import { useRef } from "react";
import { Icon } from "../ui-icon";
import styles from "./ops.module.css";

export function Guide() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className={styles.help} onClick={() => dialog.current?.showModal()}>
        <Icon name="help" /> Quick guide
      </button>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby="guide-title">
        <h2 id="guide-title">Using the order list</h2>
        <h3>Find urgent orders</h3>
        <p>Choose Late for overdue orders or At risk for orders due today or in the next two working days. Holds don’t pause deadlines.</p>
        <h3>Narrow by stage</h3>
        <p>Choose a stage to update the counts for every flag. Clear filters restores the full list.</p>
        <h3>Preview a change</h3>
        <p>Open a stage to see the next steps. Previews are temporary. Changing filters or refreshing clears them.</p>
        <form method="dialog"><button className="button-primary">Got it</button></form>
      </dialog>
    </>
  );
}
