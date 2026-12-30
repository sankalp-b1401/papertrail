import type { ReactNode } from "react";
import ticket from "../ticket.module.css";
import styles from "./status.module.css";

/** A paper ticket with artwork on the stub and the content beside it. */
export function Ticket({ kind, art, children }: {
  kind: "form" | "status";
  art: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`${ticket.shadow} ${styles.place}`}>
      <div className={`${ticket.sheet} ${styles.ticket}`} data-kind={kind} data-stub="left">
        <div className={`paper ${styles.stub}`}>{art}</div>
        <div className={styles.content}>{children}</div>
      </div>
    </div>
  );
}
