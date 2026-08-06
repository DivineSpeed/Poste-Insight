import { Alert, Button, Form, Input, Typography } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import type { LoginCredentials, RequestPasswordResetInput } from "../api/auth.api";
import { ApiClientError } from "../api/http.types";
import { requestPasswordResetSchema } from "../api/schemas/passwordReset.schema.generated";
import { loginSchema } from "../api/schemas/auth.schema.generated";
import logoUrl from "../assets/logo/logo.svg";
import { getErrorMessage } from "../lib/errorMessage";
import { zodFieldRule } from "../lib/zodAntdRule";
import { useLogin, useRequestPasswordReset } from "../hooks/useSession";
import { ROUTES } from "../routes/paths";
import styles from "./LoginPage.module.css";

const { Title, Text } = Typography;

// The <<Authenticate>> and <<Request password reset>> boundary class per
// sprint-1/class/class.md — both live here since refinement.md scopes
// "click Forgot password" as an action taken directly on the login page,
// not a separate route.
export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "forgotPassword">("login");

  return (
    <div className={styles.page}>
      <div className={styles.brandPanel}>
        <span className={styles.texture} />
        <span className={`${styles.decorDiamond} ${styles.decorDiamond1}`} />
        <span className={`${styles.decorDiamond} ${styles.decorDiamond2}`} />
        <span className={`${styles.decorDiamond} ${styles.decorDiamond3}`} />
        <span className={`${styles.decorDiamond} ${styles.decorDiamond4}`} />
        <div className={styles.logoBadge}>
          <img src={logoUrl} alt="La Poste Tunisienne" className={styles.brandLogo} />
        </div>
        <span className={styles.brandName}>{t("app.title")}</span>
        <span className={styles.brandAccent} />
      </div>
      <div className={styles.formPanel}>
        <div className={styles.formWrapper}>
          {mode === "login" ? (
            <LoginForm
              onForgotPassword={() => setMode("forgotPassword")}
              // react-router-dom's navigate() returns a Promise (view-transition
              // support) — intentionally not awaited here, same pattern as
              // i18n/index.ts's i18n.init() call.
              onSuccess={() => void navigate(ROUTES.HOME)}
            />
          ) : (
            <ForgotPasswordForm onBack={() => setMode("login")} />
          )}
        </div>
      </div>
    </div>
  );
}

function LoginForm({ onForgotPassword, onSuccess }: { onForgotPassword: () => void; onSuccess: () => void }) {
  const { t } = useTranslation();
  const loginMutation = useLogin();

  const handleFinish = (values: LoginCredentials) => {
    loginMutation.mutate(values, { onSuccess });
  };

  return (
    <>
      <Title level={2} className={styles.title}>
        {t("auth.login.title")}
      </Title>
      {loginMutation.isError && (
        <Alert
          type="error"
          showIcon
          message={
            loginMutation.error instanceof ApiClientError
              ? getErrorMessage(loginMutation.error.code, t)
              : t("errors.INTERNAL_ERROR")
          }
          className={styles.alert}
        />
      )}
      <Form<LoginCredentials>
        layout="vertical"
        size="large"
        onFinish={handleFinish}
        disabled={loginMutation.isPending}
      >
        <Form.Item
          name="email"
          label={t("auth.login.emailLabel")}
          validateFirst
          rules={[{ required: true, message: t("validation.required") }, zodFieldRule(loginSchema, "email", t)]}
        >
          <Input placeholder={t("auth.login.emailPlaceholder")} autoComplete="username" />
        </Form.Item>
        <Form.Item
          name="password"
          label={t("auth.login.passwordLabel")}
          validateFirst
          rules={[{ required: true, message: t("validation.required") }, zodFieldRule(loginSchema, "password", t)]}
        >
          <Input.Password placeholder={t("auth.login.passwordPlaceholder")} autoComplete="current-password" />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={loginMutation.isPending}>
          {t("auth.login.submit")}
        </Button>
      </Form>
      <Button type="link" onClick={onForgotPassword} className={styles.linkButton}>
        {t("auth.login.forgotPassword")}
      </Button>
    </>
  );
}

function ForgotPasswordForm({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const resetMutation = useRequestPasswordReset();
  const [submitted, setSubmitted] = useState(false);

  const handleFinish = (values: RequestPasswordResetInput) => {
    resetMutation.mutate(values, { onSuccess: () => setSubmitted(true) });
  };

  if (submitted) {
    return (
      <>
        <Title level={2} className={styles.title}>
          {t("auth.forgotPassword.title")}
        </Title>
        <Text>{t("auth.forgotPassword.confirmation")}</Text>
        <div className={styles.spacedTop}>
          <Button type="link" onClick={onBack} className={styles.linkButton}>
            {t("auth.login.backToLogin")}
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <Title level={2} className={styles.title}>
        {t("auth.forgotPassword.title")}
      </Title>
      <Text type="secondary">{t("auth.forgotPassword.description")}</Text>
      {resetMutation.isError && (
        <Alert type="error" showIcon message={t("errors.INTERNAL_ERROR")} className={styles.spacedTop} />
      )}
      <Form<RequestPasswordResetInput>
        layout="vertical"
        size="large"
        onFinish={handleFinish}
        className={styles.spacedTop}
        disabled={resetMutation.isPending}
      >
        <Form.Item
          name="email"
          label={t("auth.login.emailLabel")}
          validateFirst
          rules={[
            { required: true, message: t("validation.required") },
            zodFieldRule(requestPasswordResetSchema, "email", t),
          ]}
        >
          <Input placeholder={t("auth.login.emailPlaceholder")} autoComplete="email" />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={resetMutation.isPending}>
          {t("auth.forgotPassword.submit")}
        </Button>
      </Form>
      <Button type="link" onClick={onBack} className={styles.linkButtonSpaced}>
        {t("auth.login.backToLogin")}
      </Button>
    </>
  );
}
