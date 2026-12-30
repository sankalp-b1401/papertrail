import { PRIORITIES, type Priority } from "../../lib/priorities";
import { Help } from "../help";
import styles from "./priority-help.module.css";

const RESULTS: Record<Priority, { title: string; detail: string }> = {
  TODAY: { title: "Due today", detail: "Can still be on time" },
  OVERDUE: { title: "Overdue", detail: "Already missed" },
  COMING_UP: { title: "Coming up", detail: "Still has time" },
  ON_HOLD: { title: "On hold", detail: "Check if it can resume" },
  DELIVERED: { title: "Delivered", detail: "Nothing left to do" },
};

/** Explains lib/priorities.ts as a flow chart: questions, then priority, then ties. */
export function PriorityHelp() {
  return (
    <Help label="How it works" title="How today’s priorities work" wide>
      <p className={styles.note}>
        <strong>Deadline</strong> = the due date, or the date the customer needs it by if that’s earlier.
      </p>
      <div className={styles.chart}>
        <h3 className={styles.askHead}>Decision</h3>
        <h3 className={styles.resultHead}>Priority</h3>

        <Question>Ready to work on?</Question>
        <span className={styles.branch}>No</span>
        <span className={styles.down}>Yes</span>

        <Question>Deadline today?</Question>
        <Outcome label="Yes" priority="TODAY" />
        <span className={styles.down}>No</span>

        <Question>Deadline passed?</Question>
        <Outcome label="Yes" priority="OVERDUE" />
        <span className={styles.down}>No</span>

        <div className={styles.step}>Deadline is later</div>
        <Outcome priority="COMING_UP" />

        <span className={styles.skip} />
        <Question>On hold?</Question>
        <Outcome label="Yes" priority="ON_HOLD" />
        <span className={styles.down}>No</span>

        <div className={styles.step}>Already delivered</div>
        <Outcome priority="DELIVERED" />

        <span className={styles.bracket} />
        <h3 className={styles.tieHead}>Order within a priority</h3>
        <div className={styles.tie}>
          <div className={styles.answer}>Earliest deadline first</div>
          <span className={styles.up}>No</span>
          <Question>Same deadline?</Question>
          <span className={styles.down}>Yes</span>
          <div className={styles.answer}>Order received first</div>
        </div>
      </div>
    </Help>
  );
}

function Question({ children }: { children: string }) {
  return <div className={styles.question}><span>{children}</span></div>;
}

function Outcome({ label, priority }: { label?: string; priority: Priority }) {
  const { title, detail } = RESULTS[priority];
  return (
    <>
      <span className={styles.across}>{label}</span>
      <div className={styles.result} data-priority={priority}>
        <span className={styles.rank}>{PRIORITIES.indexOf(priority) + 1}</span>
        <div>
          <strong>{title}</strong>
          <span>{detail}</span>
        </div>
      </div>
    </>
  );
}
