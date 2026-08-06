import { Typography } from "antd";
import { useTranslation } from "react-i18next";

const { Title, Text } = Typography;

// Placeholder — module E (Anomaly Alerts, modules.md) replaces this with
// the real live-updating anomaly list. The nav entry itself isn't
// speculative (see routes/navItems.tsx); only this page's content is.
export default function AnomaliesPage() {
  const { t } = useTranslation();

  return (
    <>
      <Title level={3}>{t("nav.anomalies")}</Title>
      <Text type="secondary">{t("nav.comingSoon")}</Text>
    </>
  );
}
