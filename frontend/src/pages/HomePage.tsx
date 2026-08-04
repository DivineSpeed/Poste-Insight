import { Button, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { useAuth } from "../auth/AuthContext";
import { useLogout } from "../hooks/useSession";
import styles from "./HomePage.module.css";

const { Title } = Typography;

// Placeholder authenticated landing — module C replaces this with the real
// office/network dashboard. Deliberately minimal: just enough to prove the
// login -> land -> logout loop works end to end. Rendered inside
// ProtectedRoute, so `user` is never actually null here in practice; once
// logout succeeds, ProtectedRoute redirects on its own next render (no
// imperative navigate() needed — see useSession.ts's onSuccess).
export default function HomePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const logoutMutation = useLogout();

  return (
    <div className={styles.page}>
      <Title level={3}>{t("auth.welcome", { fullName: user?.fullName ?? "" })}</Title>
      <Button onClick={() => logoutMutation.mutate()} loading={logoutMutation.isPending}>
        {t("auth.logout")}
      </Button>
    </div>
  );
}
