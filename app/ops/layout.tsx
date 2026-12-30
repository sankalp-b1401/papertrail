import { connection } from "next/server";
import type { ReactNode } from "react";
import { getToday } from "../../lib/business-date";
import { BrandLogo } from "../brand-logo";
import { formatToday } from "../format";
import { Icon } from "../ui-icon";
import styles from "./layout.module.css";

export default async function OperationsLayout({ children }: { children: ReactNode }) {
  // Read the business date for each request, not once during the build.
  await connection();
  const today = getToday();
  return (
    <div className={`dots ${styles.shell}`}>
      <header className={styles.header}>
        <BrandLogo />
        <span className={styles.area}>Operations</span>
        <time className={styles.today} dateTime={today}>
          <Icon name="calendar" size={39} weight={1.6} /> {formatToday(today)}
        </time>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
