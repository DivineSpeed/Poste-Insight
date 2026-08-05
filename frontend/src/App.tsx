import { App as AntdApp } from "antd";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import { AppRoutes } from "./routes/AppRoutes";

// AntD's <App> context provider — needed the moment a component wants
// message/notification/Modal.confirm to actually pick up antdTheme's
// tokens (AntD v5's documented recommendation over the static
// message.error(...) import, which can't consume ConfigProvider's theme).
// First real need: UsersListPage's row-action error toasts.
export default function App() {
  return (
    <BrowserRouter>
      <AntdApp>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </AntdApp>
    </BrowserRouter>
  );
}
