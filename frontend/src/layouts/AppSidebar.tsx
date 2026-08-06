import { MenuFoldOutlined, MenuUnfoldOutlined } from "@ant-design/icons";
import { Layout, Menu } from "antd";
import type { MenuProps } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import logoUrl from "../assets/logo/logo.svg";
import { useAuth } from "../auth/AuthContext";
import { NAV_ITEMS } from "../routes/navItems";
import styles from "./AppSidebar.module.css";

const COLLAPSE_STORAGE_KEY = "poste-insight-sidebar-collapsed";

function readStoredCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

//Built on AntD's own Layout.Sider/Menu (this project's established "AntD component
// + CSS Module for spacing" convention, used by every other page) instead
// of hand-rolled <aside>/<nav> markup. No user/settings block here (moved to
// AppTopbar), and the collapse toggle is always-visible at the bottom
// (trigger={null} removes AntD's own default trigger so this one replaces
// it) rather than a hover-swap on the logo.
//
// Navy fill (theme="dark" on Menu, siderBg in antdTheme.ts) continues
// LoginPage's own brand panel into the persistent chrome instead of it
// disappearing after login — the design-system pass, see conventions.md's
// Design system subsection. The logo needs a white badge behind it here for
// the same reason LoginPage's does: the logo's own navy ink would vanish
// against a navy background otherwise.
export function AppSidebar() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(readStoredCollapsed);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_STORAGE_KEY, String(next));
      } catch {
        // Private-browsing/storage-disabled: collapse state just won't persist.
      }
      return next;
    });
  }

  const items: MenuProps["items"] = NAV_ITEMS.filter((item) => user && item.allow.includes(user.role)).map(
    (item) => ({ key: item.path, icon: item.icon, label: t(item.labelKey) }),
  );

  return (
    <Layout.Sider collapsed={collapsed} collapsible trigger={null} width={220} className={styles.sider}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <span className={styles.brandLogoBadge}>
            <img src={logoUrl} alt={t("app.title")} className={styles.brandLogo} />
          </span>
          {!collapsed && <span className={styles.brandName}>{t("app.title")}</span>}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={items}
          // react-router-dom's navigate() returns a Promise (view-transition
          // support) — intentionally not awaited, same pattern as
          // LoginPage.tsx's onSuccess navigate() call.
          onClick={({ key }) => void navigate(key)}
          className={styles.menu}
        />
        <button
          type="button"
          className={styles.collapseToggle}
          onClick={toggleCollapsed}
          aria-label={t(collapsed ? "nav.expand" : "nav.collapse")}
        >
          {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
        </button>
      </div>
    </Layout.Sider>
  );
}
