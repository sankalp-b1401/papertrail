import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./site-header.module.css";

export function SiteHeader({ area, children }: { area: string; children?: ReactNode }) {
  return (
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
        <span className={styles.area}>{area}</span>
        {children}
      </div>
    </header>
  );
}
