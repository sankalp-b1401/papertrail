import type { Metadata } from "next";
import { Guide } from "./guide";
import Link from "next/link";
import { OrderList } from "./order-list";
import styles from "./ops.module.css";

export const metadata: Metadata = { title: "Orders · PaperTrail" };

export default function OperationsPage() {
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
      <main className="page">
        <OrderList />
      </main>
    </>
  );
}
