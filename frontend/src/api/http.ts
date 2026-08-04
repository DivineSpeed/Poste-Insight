import { queryClient } from "../queryClient";
import { ApiClientError } from "./http.types";
import type { ApiErrorBody, ApiSuccessBody } from "./http.types";

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
}

// The single place that knows about VITE_API_BASE_URL, sends the JWT
// cookie (credentials: "include"), and unwraps the locked
// { success, data } / { success: false, error } shape from
// implementation-plan.md. Nothing above this layer touches fetch or the
// response envelope directly — see conventions.md's API-client layer.
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? "GET",
    credentials: "include",
    headers: options.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const body = (await response.json()) as ApiSuccessBody<T> | ApiErrorBody;

  if (!body.success) {
    // Any 401, from any call — not just /auth/me — means the session is no
    // longer valid (deactivation/force-logout/expiry). Clearing the cached
    // session here, rather than navigating imperatively, lets
    // ProtectedRoute redirect on its own next render — see conventions.md.
    if (response.status === 401) {
      queryClient.setQueryData(["session"], null);
    }
    throw new ApiClientError(body.error.message, body.error.code, response.status);
  }

  return body.data;
}
