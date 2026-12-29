import Link from "next/link";
import type { ReactNode } from "react";
import { Guide } from "./guide";
import styles from "./ops.module.css";

export default function OperationsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className={styles.header}>
        <div className={styles.bar}>
          <Link href="/" className={styles.logo}>
            <picture>
              <source
                media="(max-width: 767px)"
                srcSet="/brand/papertrail-wordmark.png"
                width={1456}
                height={328}
              />
              <img
                src="/brand/papertrail-horizontal.png"
                width={2016}
                height={584}
                alt="PaperTrail"
              />
            </picture>
          </Link>
          <span className={styles.area}>Operations</span>
          <Guide />
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
