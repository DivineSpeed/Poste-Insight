import { AlertOutlined, ShopOutlined, WarningOutlined } from "@ant-design/icons";
import { Descriptions, Drawer, Spin, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { SeverityTag } from "../../components/SeverityTag";
import { useAnomaly } from "../../hooks/useAnomalies";
import { useOfficeNameById } from "../../hooks/useOffices";
import { formatDate } from "../../lib/formatDate";
import styles from "./AnomalyDetailDrawer.module.css";

const { Title, Text } = Typography;

interface AnomalyDetailDrawerProps {
  anomalyId: string | null;
  onClose: () => void;
}

// Module E: "no status/acknowledgment workflow" — unlike UserDetailDrawer,
// purely view-only, no edit toggle. Drawer over AnomaliesListPage via local
// component state, same established pattern (conventions.md's Detail/
// create UI shape section) — fetches by id via useAnomaly(id) so it's
// always cache-fresh after a live SSE update, rather than being handed a
// full row object from the table.
export function AnomalyDetailDrawer({ anomalyId, onClose }: AnomalyDetailDrawerProps) {
  const { t } = useTranslation();

  return (
    <Drawer open={anomalyId !== null} onClose={onClose} width={480} title={t("anomalies.detail.title")} destroyOnHidden>
      {/* key={anomalyId}: fresh DrawerBody instance per selection, same
      reasoning as UserDetailDrawer.tsx. */}
      {anomalyId && <DrawerBody key={anomalyId} anomalyId={anomalyId} />}
    </Drawer>
  );
}

function DrawerBody({ anomalyId }: { anomalyId: string }) {
  const { t } = useTranslation();
  const { data: anomaly, isLoading } = useAnomaly(anomalyId);
  const officeNameById = useOfficeNameById();

  if (isLoading || !anomaly) {
    return (
      <div className={styles.loading}>
        <Spin />
      </div>
    );
  }

  const detailsEntries = Object.entries(anomaly.details);

  return (
    <>
      <div className={styles.header}>
        {anomaly.severity && <SeverityTag severity={anomaly.severity} />}
        <Text type="secondary">{formatDate(anomaly.occurredAt)}</Text>
      </div>

      <Title level={5}>{t("anomalies.detail.description")}</Title>
      <div className={styles.descriptionBlock}>
        <Text>{anomaly.description}</Text>
      </div>

      <div className={styles.infoCard}>
        <div className={styles.infoRow}>
          <ShopOutlined className={styles.infoIcon} />
          <div className={styles.infoRowText}>
            <span className={styles.infoLabel}>{t("anomalies.list.columns.office")}</span>
            <span>{officeNameById.get(anomaly.officeId) ?? anomaly.officeId}</span>
          </div>
        </div>
        <div className={styles.infoRow}>
          <AlertOutlined className={styles.infoIcon} />
          <div className={styles.infoRowText}>
            <span className={styles.infoLabel}>{t("anomalies.detail.anomalyScore")}</span>
            <span>{anomaly.anomalyScore.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* Explicit "no insight" placeholder when null, not an omitted
      section — refinement.md's documented behavior (revised from an earlier
      omit-entirely version once real generated output showed a bare gap
      read as broken/missing rather than "nothing found here"). Muted Text
      for the empty case, same established pattern as noDetails below —
      keeps it visually distinct from the found-a-pattern card instead of
      both states looking the same. */}
      {anomaly.patternInsight ? (
        <div className={styles.patternInsightCard}>
          <div className={styles.patternInsightHeader}>
            <WarningOutlined className={styles.patternInsightIcon} />
            <Text strong>{t("anomalies.detail.patternInsightTitle")}</Text>
          </div>
          <Text>{anomaly.patternInsight}</Text>
        </div>
      ) : (
        <Text type="secondary" className={styles.noPatternInsight}>
          {t("anomalies.detail.noPatternInsight")}
        </Text>
      )}

      <Title level={5} className={styles.detailsTitle}>
        {t("anomalies.detail.rawDetails")}
      </Title>
      {/* Generic key-value rendering, no fixed shape assumed — matches
      API-CONTRACT.md's design (details' keys vary record-to-record). */}
      {detailsEntries.length === 0 ? (
        <Text type="secondary">{t("anomalies.detail.noDetails")}</Text>
      ) : (
        <Descriptions bordered column={1} size="small">
          {detailsEntries.map(([key, value]) => (
            <Descriptions.Item key={key} label={key}>
              {String(value)}
            </Descriptions.Item>
          ))}
        </Descriptions>
      )}
    </>
  );
}
