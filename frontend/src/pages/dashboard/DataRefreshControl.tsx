import { ClockCircleOutlined, ReloadOutlined } from "@ant-design/icons";
import { Button, Space, Tooltip, Typography, theme } from "antd";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useRefreshStatus, useTriggerRefresh } from "../../hooks/useDataRefresh";
import { useMutationErrorToast } from "../../hooks/useMutationErrorToast";
import { formatRelativeTime } from "../../lib/formatDate";

const { Text } = Typography;

// Client-side cooldown (US-17 design) — the real safety net is the
// backend's own isRefreshing guard; this just keeps the button disabled for
// a while after *any* completed refresh, cron or manual, so it's derived
// from the shared lastCompletedAt rather than a locally-tracked "I just
// clicked" flag.
const REFRESH_COOLDOWN_MS = 60_000;
const TICK_INTERVAL_MS = 1000;

// Ticks so the relative-time label and the cooldown countdown both stay
// live without a refetch — useRefreshStatus's own polling only needs to be
// frequent enough to catch a cron-triggered refresh, not to drive this
// second-by-second display.
function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

// US-17 (modules.md module F) — Admin-only "Refresh now" for the KPI+
// predictions poll (dataRefresh.service.ts's triggerRefresh now bundles
// both, Phase 3C). Lives in NetworkDashboardView's tab bar row
// (tabBarExtraContent) and NetworkForecastView's own header row — same
// self-contained control, two Admin-only network views.
export function DataRefreshControl() {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const now = useNow(TICK_INTERVAL_MS);
  const { data: status } = useRefreshStatus();
  const triggerMutation = useTriggerRefresh();
  const onMutationError = useMutationErrorToast();

  const lastCompletedAt = status?.lastCompletedAt ? new Date(status.lastCompletedAt) : null;
  const isCoolingDown = lastCompletedAt ? now.getTime() - lastCompletedAt.getTime() < REFRESH_COOLDOWN_MS : false;
  const isBusy = status?.isRefreshing === true || triggerMutation.isPending;

  return (
    <Space size="small">
      {status && (
        <Tooltip title={t("dashboard.network.refresh.tooltip")}>
          <Space size={4}>
            <ClockCircleOutlined style={{ color: token.colorPrimary }} />
            <Text style={{ color: token.colorPrimary }}>
              {lastCompletedAt ? formatRelativeTime(lastCompletedAt, now) : t("dashboard.network.refresh.never")}
            </Text>
          </Space>
        </Tooltip>
      )}
      <Tooltip title={t("dashboard.network.refresh.action")}>
        <Button
          shape="circle"
          icon={<ReloadOutlined />}
          loading={isBusy}
          disabled={!status || isBusy || isCoolingDown}
          aria-label={t("dashboard.network.refresh.action")}
          onClick={() => triggerMutation.mutate(undefined, { onError: onMutationError })}
        />
      </Tooltip>
    </Space>
  );
}
