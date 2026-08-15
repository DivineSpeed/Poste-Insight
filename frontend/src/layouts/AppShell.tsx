import { Layout } from "antd";
import { Outlet } from "react-router-dom";
import { AppFooter } from "./AppFooter";
import { AppSidebar } from "./AppSidebar";
import { AppTopbar } from "./AppTopbar";
import styles from "./AppShell.module.css";

// The persistent chrome around every authenticated page — nested as one
// layout route in AppRoutes.tsx (wrapped once in ProtectedRoute, instead of
// every page repeating it), rendering the current page via <Outlet/>.
export function AppShell() {
  return (
    <Layout className={styles.shell}>
      <AppSidebar />
      <Layout>
        <AppTopbar />
        <Layout.Content className={styles.content}>
          <Outlet />
        </Layout.Content>
        <AppFooter />
      </Layout>
    </Layout>
  );
}
