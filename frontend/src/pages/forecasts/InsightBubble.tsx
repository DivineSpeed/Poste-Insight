import { BulbOutlined, CheckCircleOutlined, CloseOutlined, InfoCircleOutlined, ReloadOutlined } from "@ant-design/icons";
import { Button, FloatButton, Popover, Spin, Typography } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { PredictionMetric } from "../../api/enums.generated";
import type { OfficeInsight } from "../../api/insights.api";
import { useRegenerateInsight } from "../../hooks/useInsights";
import { useMutationErrorToast } from "../../hooks/useMutationErrorToast";
import { formatRelativeTime } from "../../lib/formatDate";
import { BRAND_COLORS } from "../../theme/tokens";
import { DeltaBadge } from "../dashboard/DeltaBadge";
import styles from "./InsightBubble.module.css";

const { Text } = Typography;

interface InsightBubbleProps {
  officeId: string;
  metric: PredictionMetric;
  metricLabel: string;
  /** From the predicted-change signal OfficeForecastView already fetched
   * for the stat cards — the trend arrow is rendered from this real,
   * already-computed number, never restated by the LLM (see
   * insightGeneration.prompts.ts's own comment on why). */
  changePercent: number | null;
  /** undefined = the office insights query itself hasn't loaded yet, null =
   * loaded but no AIInsight row exists for this metric (not reached by the
   * eager scan yet, or genuinely no forecast data). */
  insight: OfficeInsight | null | undefined;
}

// Module I's insight panel (office view only, Phase 5) — a floating,
// chat-bubble-style trigger rather than an inline card in the tab content,
// per live feedback: contextual to whichever metric tab is currently
// active, not competing for space with the stat cards/charts. Deliberately
// not a Drawer: the content is genuinely short, and a Drawer reads as "open
// a detail view" in this codebase (UserDetailDrawer, AnomalyDetailDrawer)
// — a heavier interaction than a glanceable assistant note. `trigger={[]}`
// makes the Popover's `open` fully self-managed (FloatButton's onClick +
// the explicit close button below) instead of AntD's own click/outside-
// click handling — the point being that switching tabs while it's open
// updates the content live instead of auto-dismissing.
export function InsightBubble({ officeId, metric, metricLabel, changePercent, insight }: InsightBubbleProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const regenerateMutation = useRegenerateInsight();
  const onMutationError = useMutationErrorToast();

  const handleRegenerate = () => {
    regenerateMutation.mutate({ officeId, metric }, { onError: onMutationError });
  };

  const content = (
    <div className={styles.content}>
      <div className={styles.header}>
        <Text strong className={styles.headerTitle}>
          {t("forecasts.insight.title", { metric: metricLabel })}
        </Text>
        <Button
          type="text"
          size="small"
          className={styles.closeButton}
          icon={<CloseOutlined />}
          aria-label={t("forecasts.insight.close")}
          onClick={() => setOpen(false)}
        />
      </div>

      <div className={styles.body}>
        {insight === undefined ? (
          <div className={styles.loading}>
            <Spin size="small" />
          </div>
        ) : insight ? (
          <>
            <div className={styles.headlineRow}>
              <Text strong className={styles.headline}>
                {insight.content.headline}
              </Text>
              <div className={styles.headlineDelta}>
                <DeltaBadge deltaPercent={changePercent} higherIsBetter />
              </div>
            </div>
            <ul className={styles.insightList}>
              <li className={styles.insightListItem}>
                <InfoCircleOutlined className={styles.insightListIcon} />
                <span>{insight.content.explanation}</span>
              </li>
              <li className={styles.insightListItem}>
                <CheckCircleOutlined className={styles.insightListIcon} />
                <span>{insight.content.recommendation}</span>
              </li>
            </ul>
          </>
        ) : (
          <Text type="secondary" className={styles.text}>
            {t("forecasts.insight.empty")}
          </Text>
        )}
      </div>

      <div className={styles.footer}>
        {insight && (
          <Text type="secondary" className={styles.timestamp}>
            {t("forecasts.insight.generatedAt", { time: formatRelativeTime(insight.lastGeneratedAt) })}
          </Text>
        )}
        <Button
          size="small"
          icon={<ReloadOutlined />}
          loading={regenerateMutation.isPending}
          disabled={insight === undefined}
          onClick={handleRegenerate}
        >
          {/* null (loaded, genuinely empty) is the only state that reads
          "Générer" — undefined (still loading) shouldn't claim there's no
          insight to regenerate before that's actually known. */}
          {insight === null ? t("forecasts.insight.generate") : t("forecasts.insight.regenerate")}
        </Button>
      </div>
    </div>
  );

  return (
    // destroyOnHidden: AntD/rc-trigger otherwise keeps a closed Popover's
    // content mounted (cached for its own close animation, just hidden via
    // a class) — that would leave the insight text discoverable in the DOM
    // (and to assistive tech) even while visually closed.
    <Popover open={open} trigger={[]} destroyOnHidden content={content} placement="topRight" classNames={{ root: styles.popover }}>
      <FloatButton
        icon={<BulbOutlined style={{ color: BRAND_COLORS.navy }} />}
        rootClassName={styles.bubbleButton}
        tooltip={open ? undefined : t("forecasts.insight.bubbleTooltip")}
        aria-label={t("forecasts.insight.bubbleTooltip")}
        onClick={() => setOpen((previous) => !previous)}
      />
    </Popover>
  );
}
