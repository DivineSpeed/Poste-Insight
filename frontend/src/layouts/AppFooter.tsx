import { MailOutlined } from "@ant-design/icons";
import { Layout, Typography } from "antd";
import { useTranslation } from "react-i18next";
import styles from "./AppFooter.module.css";

const { Text, Link } = Typography;

// Mirrors .env.example's ADMIN_EMAIL (the bootstrap Admin — the de facto single point of
// contact this app already funnels account issues through). No shared package between
// frontend/backend to source this from at build time — update by hand if the real deployment's
// admin email changes.
const SUPPORT_EMAIL = "admin@poste-insight.local";

// Supervisor-requested (not a module-driven feature) — one line, not a multi-column
// marketing-style footer competing with page content for space, but with real presence: a bold
// copyright genuinely centered in the bar (the empty leading <span> is a real layout spacer —
// AppFooter.module.css's 3-column grid needs a same-sized opposite counterweight to the
// right-aligned support link for the center column to land at true center), and the support link
// as a colored, icon-led control pinned to the far right — same "never rely on color alone, pair
// it with an icon" habit RoleTag/SeverityTag already establish.
export function AppFooter() {
  const { t } = useTranslation();
  const year = new Date().getFullYear();

  return (
    <Layout.Footer className={styles.footer}>
      <span />
      <Text type="secondary" className={styles.copyright}>{t("app.footer.copyright", { year })}</Text>
      <Link href={`mailto:${SUPPORT_EMAIL}`} className={styles.link}>
        <MailOutlined />
        {t("app.footer.support")}
      </Link>
    </Layout.Footer>
  );
}
