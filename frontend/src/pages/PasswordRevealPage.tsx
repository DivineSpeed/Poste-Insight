import { CopyOutlined, RedoOutlined } from "@ant-design/icons";
import { Alert, App as AntdApp, Button, Input, Space, Spin, Tooltip, Typography } from "antd";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { ApiClientError } from "../api/http.types";
import { redeemPasswordRevealToken } from "../api/passwordReveal.api";
import type { RedeemedPasswordReveal } from "../api/passwordReveal.api";
import { useRegeneratePasswordRevealSession } from "../hooks/usePasswordReveal";
import { AuthPageLayout } from "../layouts/AuthPageLayout";
import { getErrorMessage } from "../lib/errorMessage";
import { ROUTES } from "../routes/paths";
import styles from "./PasswordRevealPage.module.css";

const { Title, Text } = Typography;

// The one shared reveal page serving both a just-created account's first
// reveal and a later Admin-triggered reset (modules.md module B) — driven
// entirely by the ?token= query param, no auth required (the recipient has
// no session yet). Redeeming the link (single-use) regenerates a password
// and issues a short-lived, reusable regenerate session; a dead link (used/
// expired/missing) replaces the whole page with an error state, while a
// dead regenerate session only disables the "Regenerate" button — the
// already-revealed password stays on screen either way.
export default function PasswordRevealPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [reveal, setReveal] = useState<RedeemedPasswordReveal | null>(null);
  const [redeemError, setRedeemError] = useState<unknown>(null);
  const hasRedeemed = useRef(false);

  // Deliberately a plain promise + useState here, not useRedeemPasswordRevealToken
  // (a useMutation hook). Confirmed empirically: under React 18 StrictMode's
  // dev-only effect double-invoke (mount → cleanup → mount), a mutation
  // fired from inside an effect can have its result silently lost — the
  // real, single network call still fires (the hasRedeemed guard below
  // prevents a second one), but useMutation's own internal subscription,
  // torn down and rebuilt by the double-invoke, ends up not listening by
  // the time the response arrives, so isSuccess/data never update and the
  // page is stuck loading forever. A raw Promise's .then() has no such
  // subscription to lose — it always fires — so it isn't affected. Every
  // other mutation in this codebase is click-triggered (StrictMode doesn't
  // double-invoke event handlers), which is why this never came up before;
  // it's specific to firing one automatically from a mount effect. The
  // Regenerate button below stays a real useMutation since it's click-only.
  useEffect(() => {
    if (!token || hasRedeemed.current) {
      return;
    }
    hasRedeemed.current = true;
    redeemPasswordRevealToken(token).then(setReveal).catch(setRedeemError);
  }, [token]);

  if (!token) {
    return (
      <AuthPageLayout>
        <RevealErrorState message={t("errors.PASSWORD_REVEAL_TOKEN_INVALID")} />
      </AuthPageLayout>
    );
  }

  if (redeemError) {
    return (
      <AuthPageLayout>
        <RevealErrorState
          message={
            redeemError instanceof ApiClientError ? getErrorMessage(redeemError.code, t) : t("errors.INTERNAL_ERROR")
          }
        />
      </AuthPageLayout>
    );
  }

  if (!reveal) {
    return (
      <AuthPageLayout>
        <div className={styles.loading}>
          <Spin size="large" />
        </div>
      </AuthPageLayout>
    );
  }

  return (
    <AuthPageLayout>
      <RevealedPassword reveal={reveal} />
    </AuthPageLayout>
  );
}

function RevealErrorState({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <>
      <Title level={2} className={styles.title}>
        {t("passwordReveal.errorTitle")}
      </Title>
      <Alert type="error" showIcon message={message} />
      <Link to={ROUTES.LOGIN} className={styles.linkButton}>
        {t("auth.login.backToLogin")}
      </Link>
    </>
  );
}

function RevealedPassword({ reveal }: { reveal: RedeemedPasswordReveal }) {
  const { t } = useTranslation();
  const { message } = AntdApp.useApp();
  const regenerateMutation = useRegeneratePasswordRevealSession();
  // The mutation's own data is the source of truth for a fresh password
  // once regenerated at least once; reveal.password (from the initial
  // redeem) is the fallback before that ever happens.
  const password = regenerateMutation.data?.password ?? reveal.password;

  function handleCopy() {
    navigator.clipboard
      .writeText(password)
      .then(() => message.success(t("passwordReveal.copied")))
      .catch(() => message.error(t("passwordReveal.copyFailed")));
  }

  function handleRegenerate() {
    regenerateMutation.mutate(reveal.sessionToken);
  }

  const regenerateError = regenerateMutation.error;

  return (
    <>
      <Title level={2} className={styles.title}>
        {t("passwordReveal.title")}
      </Title>
      <Text type="secondary">{t("passwordReveal.description", { fullName: reveal.fullName })}</Text>

      <Space.Compact className={styles.passwordRow}>
        <Input
          readOnly
          value={password}
          className={styles.passwordInput}
          onFocus={(event) => event.target.select()}
        />
        <Tooltip title={t("passwordReveal.copy")}>
          <Button icon={<CopyOutlined />} onClick={handleCopy} aria-label={t("passwordReveal.copy")} />
        </Tooltip>
        <Tooltip title={t("passwordReveal.regenerate")}>
          <Button
            icon={<RedoOutlined />}
            onClick={handleRegenerate}
            loading={regenerateMutation.isPending}
            disabled={regenerateMutation.isError}
            aria-label={t("passwordReveal.regenerate")}
          />
        </Tooltip>
      </Space.Compact>

      {regenerateMutation.isError && (
        <Alert
          type="warning"
          showIcon
          className={styles.spacedTop}
          message={
            regenerateError instanceof ApiClientError
              ? getErrorMessage(regenerateError.code, t)
              : t("errors.INTERNAL_ERROR")
          }
        />
      )}

      <Alert type="warning" showIcon className={styles.warning} message={t("passwordReveal.warning")} />

      <Link to={ROUTES.LOGIN} className={styles.linkButton}>
        {t("auth.login.backToLogin")}
      </Link>
    </>
  );
}
