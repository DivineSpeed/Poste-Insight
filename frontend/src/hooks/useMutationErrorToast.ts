import { App as AntdApp } from "antd";
import { useTranslation } from "react-i18next";
import { ApiClientError } from "../api/http.types";
import { getErrorMessage } from "../lib/errorMessage";

// Shared "show this mutation's error as a toast" logic — first needed by
// UsersListPage's row actions, then UserDetailDrawer's reset-password
// action, so it lives here instead of being redefined per component.
export function useMutationErrorToast() {
  const { t } = useTranslation();
  const { message } = AntdApp.useApp();

  return (error: Error) => {
    if (error instanceof ApiClientError) {
      void message.error(getErrorMessage(error.code, t));
    } else {
      void message.error(t("errors.INTERNAL_ERROR"));
    }
  };
}
