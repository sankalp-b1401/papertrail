import Link from "next/link";
import type { ReactNode } from "react";
import { CustomerShell } from "./customer-shell";
import { GeneralHelp } from "./help-content";
import styles from "./home.module.css";
import { Clipboard, PaperPlane } from "./illustrations";
import ticket from "./ticket.module.css";
import { Icon, type IconName } from "./ui-icon";

export default function HomePage() {
  return (
    <CustomerShell help={<GeneralHelp />}>
      <h1 className={styles.title}>Welcome to PaperTrail</h1>
      <div className={styles.choices}>
        <Choice
          href="/status"
          tone="mint"
          art={<PaperPlane className={styles.plane} />}
          title="Customers"
          text="Check your order status with your reference and email."
          icon="search"
          action="Track my order"
        />
        <Choice
          href="/ops"
          tone="cream"
          art={<Clipboard className={styles.clipboard} />}
          title="Operations team"
          text="View all orders, update stages and manage holds."
          icon="list"
          action="View orders"
        />
      </div>
    </CustomerShell>
  );
}

type ChoiceProps = {
  href: string;
  tone: "mint" | "cream";
  art: ReactNode;
  title: string;
  text: string;
  icon: IconName;
  action: string;
};

function Choice({ href, tone, art, title, text, icon, action }: ChoiceProps) {
  return (
    <section className={`${ticket.shadow} ${styles.choice}`}>
      <div className={`${ticket.sheet} ${styles.ticket}`}>
        <div className={`paper ${styles.art}`} data-tone={tone}>{art}</div>
        <div className={styles.body}>
          <h2>{title}</h2>
          <p>{text}</p>
          <Link href={href} className="button-primary">
            <Icon name={icon} size={40} weight={icon === "list" ? 2.2 : 1.9} /> {action}
          </Link>
        </div>
      </div>
    </section>
  );
}
