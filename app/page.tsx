import Link from "next/link";
import { Icon } from "./ui-icon";
import styles from "./home.module.css";

export default function HomePage() {
  return (
    <main className={styles.welcome}>
      <div className={styles.intro}>
        <img src="/brand/papertrail-horizontal.png" width={176} height={51} alt="PaperTrail" />
        <h1>Order tracking</h1>
        <p>See what’s due, spot delays and follow each document from receipt to delivery.</p>
      </div>
      <svg className={styles.art} viewBox="0 0 440 380" fill="none" aria-hidden="true">
        <circle cx="220" cy="190" r="178" fill="var(--on-track-fill)" />
        <g stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
          <path d="M3 205C105 85 84 356 28 283S380 246 402 94" strokeDasharray="6 9" />
          <g transform="rotate(-9 220 190)">
            <rect x="99" y="137" width="250" height="167" rx="18" fill="currentColor" />
            <path d="M100 151 206 64q18-13 35 0l107 87" fill="currentColor" />
            <rect x="137" y="69" width="175" height="196" rx="9" fill="white" />
            <path d="M164 106h50m-50 26h118m-118 20h118m-118 20h75" strokeWidth="7" />
            <path d="M99 151l125 87 125-87v137q0 16-16 16H115q-16 0-16-16z" fill="var(--papertrail-mint)" />
            <path d="m104 298 105-83q15-11 30 0l105 83" fill="var(--on-track-fill)" />
          </g>
          <circle cx="323" cy="265" r="45" fill="currentColor" />
          <path d="m303 265 14 14 27-30" stroke="var(--papertrail-mint)" strokeWidth="8" />
          <path d="M68 88v24M56 100h24m269-47v28m-14-14h28M103 319v16m-8-8h16" />
          <circle cx="402" cy="94" r="7" fill="var(--papertrail-mint)" />
        </g>
      </svg>
      <div className={styles.choices}>
        <Choice
          href="/ops"
          icon="all"
          audience="For operations teams"
          title="View orders list"
          text="Spot late orders, move them forward and see who changed what."
        />
        <Choice
          href="/status"
          icon="person"
          audience="For customers"
          title="View order status"
          text="Check where your order stands with your reference and email."
        />
      </div>
    </main>
  );
}

type ChoiceProps = {
  href: string;
  icon: "all" | "person";
  audience: string;
  title: string;
  text: string;
};

function Choice({ href, icon, audience, title, text }: ChoiceProps) {
  return (
    <section className={styles.choice}>
      <span className={styles.symbol}><Icon name={icon} size={24} /></span>
      <div>
        <p className={styles.audience}>{audience}</p>
        {/* The link covers the whole card. */}
        <h2><Link href={href}>{title}</Link></h2>
        <p>{text}</p>
      </div>
      <span className={styles.go}><Icon name="arrow" /></span>
    </section>
  );
}
