import { Typography } from "antd";
import { useTranslation } from "react-i18next";

const { Title, Text } = Typography;

// Placeholder — module D (Forecasts Display, modules.md) replaces this
// with the real historical + forecast overlay charts. The nav entry itself
// isn't speculative (see routes/navItems.tsx); only this page's content is.
export default function ForecastsPage() {
  const { t } = useTranslation();

  return (
    <>
      <Title level={3}>{t("nav.forecasts")}</Title>
      <Text type="secondary">{t("nav.comingSoon")}</Text>
    </>
  );
}
