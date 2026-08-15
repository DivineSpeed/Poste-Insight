import { LogoutOutlined } from "@ant-design/icons";
import { Button, Dropdown, Layout, Space, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ConfirmAction } from "../components/ConfirmAction";
import { UserAvatar } from "../components/UserAvatar";
import { useLogout } from "../hooks/useSession";
import { NAV_ITEMS } from "../routes/navItems";
import { NotificationBell } from "./NotificationBell";
import styles from "./AppTopbar.module.css";

const { Title } = Typography;

// Page title looked up from NAV_ITEMS by the current path — no second,
// separately-maintained route-title map (see navItems.tsx). The account
// corner is just UserAvatar — name/role dropped from always-visible inline
// text (no hover tooltip either, per explicit feedback — the avatar's
// aria-label still carries name/role for assistive tech), and logout moved
// into a click-revealed panel (AntD's Dropdown popupRender, not its menu
// items API — see below). Logout itself stays confirm-gated via the
// existing ConfirmAction, same as deactivate/force-logout/delete, since a
// stray click here ends a whole session — that safety property doesn't
// change, just where it lives.
export function AppTopbar() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const location = useLocation();
  const logoutMutation = useLogout();

  const activeItem = NAV_ITEMS.find((item) => item.path === location.pathname);

  return (
    <Layout.Header className={styles.header}>
      <Title level={4} style={{ margin: 0 }}>
        {activeItem ? t(activeItem.labelKey) : ""}
      </Title>
      {user && (
        <Space size="middle" align="center">
          <NotificationBell />
          {/* popupRender, not the `menu` items API — a plain onClick menu
          item would fire (and close the dropdown) before a nested
          Popconfirm's own confirm step could run, silently bypassing the
          confirm gate. A custom-rendered panel keeps ConfirmAction as the
          one real trigger, same as everywhere else in this app. */}
          <Dropdown
            trigger={["click"]}
            placement="bottomRight"
            popupRender={() => (
              <div className={styles.accountPanel}>
                <ConfirmAction
                  tooltip={t("auth.logout")}
                  confirmTitle={t("auth.logoutConfirm")}
                  onConfirm={() => logoutMutation.mutate()}
                >
                  <Button type="text" icon={<LogoutOutlined />} loading={logoutMutation.isPending} block danger>
                    {t("auth.logout")}
                  </Button>
                </ConfirmAction>
              </div>
            )}
          >
            <button
              type="button"
              className={styles.avatarTrigger}
              aria-label={`${user.fullName} — ${t(`users.role.${user.role}`)}`}
            >
              <UserAvatar fullName={user.fullName} size={32} />
            </button>
          </Dropdown>
        </Space>
      )}
    </Layout.Header>
  );
}
