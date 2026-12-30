import type { Metadata } from "next";
import { SiteHeader } from "../site-header";
import { StatusForm } from "./status-form";
import styles from "./status.module.css";

export const metadata: Metadata = {
  title: "Order status · PaperTrail",
  description: "Check where your order stands",
};

export default function StatusPage() {
  return (
    <>
      <SiteHeader area="Order status" />
      <main className={styles.page}>
        <h1>Where’s my order?</h1>
        <p className={styles.intro}>
          Enter your order reference and the email address you used for the order.
        </p>
        <StatusForm />
      </main>
    </>
  );
}
