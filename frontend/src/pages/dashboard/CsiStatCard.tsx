import { DownOutlined } from "@ant-design/icons";
import { Card, Col, Collapse, Row, Statistic, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { CsiBreakdown, StatCard as StatCardType } from "../../api/dashboard.api";
import { DeltaBadge } from "./DeltaBadge";
import styles from "./CsiStatCard.module.css";

const { Text } = Typography;

const scoreFormatter = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const asPercent = (fraction: number) => `${(fraction * 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} %`;

const CSI_TERMS: { key: keyof CsiBreakdown; labelKey: string }[] = [
  { key: "complaint", labelKey: "dashboard.office.csiBreakdown.complaint" },
  { key: "wait", labelKey: "dashboard.office.csiBreakdown.wait" },
  { key: "processing", labelKey: "dashboard.office.csiBreakdown.processing" },
  { key: "delay", labelKey: "dashboard.office.csiBreakdown.delay" },
];

interface CsiStatCardProps {
  statCard: StatCardType;
  breakdown: CsiBreakdown;
}

// The one stat card that isn't a plain value — modules.md's "label it
// Estimated" honesty requirement plus the real weighted formula behind it
// (see metrics.service.ts's computeCsi) make it worth actually explaining,
// not just displaying. AntD's own Collapse (ghost, ExpandIcon customized)
// drives the expand/collapse instead of a hand-rolled animation — gets the
// app-wide prefers-reduced-motion guard (theme/global.css) for free, and
// matches this app's "AntD component + CSS Module" convention every other
// animated piece already follows. A left brand-yellow accent (styles.css)
// hints there's something to open — the same "this is a deliberately
// interactive/special moment" role brand yellow already plays elsewhere
// (active-nav indicator, logo badge), not a new color invented for this.
export function CsiStatCard({ statCard, breakdown }: CsiStatCardProps) {
  const { t } = useTranslation();

  return (
    <Collapse
      ghost
      className={styles.collapse}
      expandIconPosition="end"
      expandIcon={({ isActive }) => <DownOutlined className={styles.expandIcon} rotate={isActive ? 180 : 0} />}
      items={[
        {
          key: "csi",
          className: styles.panel,
          label: (
            <div>
              <Text type="secondary" className={styles.label}>
                {t("dashboard.office.statCards.csi")}
              </Text>
              <Statistic value={statCard.value === null ? "—" : scoreFormatter(statCard.value)} />
              <DeltaBadge deltaPercent={statCard.deltaPercent} higherIsBetter />
            </div>
          ),
          children: (
            <Row gutter={[8, 8]} className={styles.breakdownRow}>
              {CSI_TERMS.map((term) => {
                const data = breakdown[term.key];
                return (
                  <Col key={term.key} xs={12} md={6}>
                    <Card size="small" className={styles.termCard}>
                      <div className={styles.termLabel}>{t(term.labelKey)}</div>
                      {data.score === null ? (
                        <Text type="secondary">{t("dashboard.office.csiBreakdown.notAvailable")}</Text>
                      ) : (
                        <>
                          <div className={styles.termScore}>{asPercent(data.score)}</div>
                          <Text type="secondary" className={styles.termWeight}>
                            {t("dashboard.office.csiBreakdown.weight", { weight: asPercent(data.weight) })}
                          </Text>
                        </>
                      )}
                    </Card>
                  </Col>
                );
              })}
            </Row>
          ),
        },
      ]}
    />
  );
}
