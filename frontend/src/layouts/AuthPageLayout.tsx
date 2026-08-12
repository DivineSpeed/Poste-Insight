import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import logoUrl from "../assets/logo/logo.svg";
import styles from "./AuthPageLayout.module.css";

// The two-column branded shell shared by every unauthenticated, standalone
// page (LoginPage, PasswordRevealPage) — extracted once PasswordRevealPage
// became a second real caller of the exact same brand-panel markup/CSS
// LoginPage.tsx originally had inline.
export function AuthPageLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();

  return (
    <div className={styles.page}>
      <div className={styles.brandPanel}>
        <span className={styles.texture} />
        <span className={`${styles.decorDiamond} ${styles.decorDiamond1}`} />
        <span className={`${styles.decorDiamond} ${styles.decorDiamond2}`} />
        <span className={`${styles.decorDiamond} ${styles.decorDiamond3}`} />
        <span className={`${styles.decorDiamond} ${styles.decorDiamond4}`} />
        <div className={styles.logoBadge}>
          <img src={logoUrl} alt="La Poste Tunisienne" className={styles.brandLogo} />
        </div>
        <span className={styles.brandName}>{t("app.title")}</span>
        <span className={styles.brandAccent} />
      </div>
      <div className={styles.formPanel}>
        <div className={styles.formWrapper}>{children}</div>
      </div>
    </div>
  );
}
