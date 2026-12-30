import type { ReactNode } from "react";
import { BrandLogo } from "./brand-logo";
import styles from "./customer-shell.module.css";
import { Help } from "./help";

/** The frame around every page outside operations. */
export function CustomerShell({ help, children }: { help: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <BrandLogo />
        <Help>{help}</Help>
      </header>
      <main className={styles.main}>{children}</main>
      <footer className={styles.footer}>
        <span>© 2027 PaperTrail</span>
        {/* Not a link yet: the project has no privacy page. */}
        <span className={styles.privacy}>Privacy</span>
      </footer>
    </div>
  );
}
