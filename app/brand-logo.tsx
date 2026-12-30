import Link from "next/link";
import styles from "./brand-logo.module.css";

/** The supplied artwork. Its height follows the font size around it. */
export function BrandLogo() {
  return (
    <Link href="/" className={styles.logo}>
      <img src="/brand/papertrail-horizontal.png" width={2016} height={584} alt="PaperTrail" />
    </Link>
  );
}
