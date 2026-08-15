import { BellOutlined, RedoOutlined, WarningOutlined } from "@ant-design/icons";
import { Badge, Button, Dropdown, List, Spin, Typography } from "antd";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { NotificationItem } from "../api/notifications.api";
import {
  useMarkAllNotificationsAsRead,
  useMarkNotificationAsRead,
  useNotificationsList,
  useNotificationsLiveUpdates,
} from "../hooks/useNotifications";
import { formatRelativeTime } from "../lib/formatDate";
import styles from "./NotificationBell.module.css";

const { Text } = Typography;

// "Load more" pages, not a full separate inbox route — see
// useNotifications.ts's useInfiniteQuery.
const NOTIFICATIONS_PAGE_SIZE = 10;

// Same source-type -> icon pairing SeverityTag already establishes for
// severity ("never rely on color alone for a badge"). Two distinct
// identity colors (not a severity signal — this trimmed NotificationItem
// doesn't carry the underlying anomaly's actual severity, so nothing here
// claims to): PASSWORD_RESET reuses the exact gold PasswordResetIcon.tsx
// already uses for this same concept; ANOMALY gets brand navy, reading as
// "an operational alert from the platform itself" rather than restating a
// severity this row doesn't have data for.
const SOURCE_STYLE: Record<NotificationItem["sourceType"], { icon: ReactNode; className: string }> = {
  ANOMALY: { icon: <WarningOutlined />, className: styles.rowIconAnomaly },
  PASSWORD_RESET: { icon: <RedoOutlined />, className: styles.rowIconPasswordReset },
};

// module F's bell/inbox UI (Sprint 3 Phase 7) — reuses the exact
// Dropdown/popupRender mechanism AppTopbar.tsx's own account menu already
// establishes (a custom-rendered floating panel, not AntD's constrained
// menu/items API) rather than a Popover (InsightBubble's glanceable-aside
// pattern) or a Drawer (reads as "open a detail view" in this codebase).
// Informational only for this pass: a row click just marks it read, no
// navigation.
export function NotificationBell() {
  const { t } = useTranslation();
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useNotificationsList(NOTIFICATIONS_PAGE_SIZE);
  const markAsReadMutation = useMarkNotificationAsRead();
  const markAllReadMutation = useMarkAllNotificationsAsRead();
  useNotificationsLiveUpdates();

  const unreadCount = data?.pages[0]?.unreadCount ?? 0;
  const notifications = data?.pages.flatMap((page) => page.notifications) ?? [];

  const handleRowClick = (notification: NotificationItem) => {
    if (!notification.isRead) {
      markAsReadMutation.mutate(notification.id);
    }
  };

  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      popupRender={() => (
        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <span className={styles.panelHeaderTitle}>
              <BellOutlined />
              <Text strong>{t("notifications.title")}</Text>
            </span>
            <Button
              type="link"
              size="small"
              disabled={unreadCount === 0 || markAllReadMutation.isPending}
              onClick={() => markAllReadMutation.mutate()}
            >
              {t("notifications.markAllRead")}
            </Button>
          </div>
          {isLoading ? (
            <div className={styles.loading}>
              <Spin size="small" />
            </div>
          ) : (
            <>
              <List<NotificationItem>
                className={styles.list}
                dataSource={notifications}
                locale={{ emptyText: t("notifications.empty") }}
                renderItem={(notification) => (
                  <List.Item
                    className={notification.isRead ? styles.row : `${styles.row} ${styles.rowUnread}`}
                    onClick={() => handleRowClick(notification)}
                  >
                    <span className={`${styles.rowIcon} ${SOURCE_STYLE[notification.sourceType].className}`}>
                      {SOURCE_STYLE[notification.sourceType].icon}
                    </span>
                    <span className={styles.rowBody}>
                      <span className={styles.rowMessageLine}>
                        {!notification.isRead && <span className={styles.unreadDot} aria-hidden="true" />}
                        <Text className={styles.rowMessage}>{notification.message}</Text>
                      </span>
                      <Text type="secondary" className={styles.rowTimestamp}>
                        {formatRelativeTime(notification.createdAt)}
                      </Text>
                    </span>
                  </List.Item>
                )}
              />
              {hasNextPage && (
                <div className={styles.panelFooter}>
                  <Button type="link" size="small" loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
                    {t("notifications.loadMore")}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    >
      <Badge count={unreadCount} size="small" offset={[-4, 4]}>
        <Button type="text" shape="circle" icon={<BellOutlined />} aria-label={t("notifications.bellLabel")} />
      </Badge>
    </Dropdown>
  );
}
