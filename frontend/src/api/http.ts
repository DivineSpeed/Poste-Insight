import { queryClient } from "../queryClient";
import { ApiClientError } from "./http.types";
import type { ApiErrorBody, ApiSuccessBody } from "./http.types";

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

// The one other thing besides fetch() that needs an absolute backend URL —
// EventSource (hooks/useSse.ts) can't go through apiRequest itself (it's
// not a fetch call), but still needs the same VITE_API_BASE_URL join this
// file already owns, rather than a second hardcoded copy.
export function getApiUrl(path: string): string {
  return `${BASE_URL}${path}`;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  // An array value serializes as a repeated key (?severity=HIGH&severity=MEDIUM),
  // matching Express's own query-parser shape — first real need: anomalies'
  // severity filter (listAnomaliesQuerySchema.severity accepts one-or-more).
  query?: Record<string, string | number | boolean | string[] | undefined>;
}

function buildUrl(path: string, query: RequestOptions["query"]): string {
  if (!query) {
    return `${BASE_URL}${path}`;
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) {
      continue;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        params.append(key, item);
      }
    } else {
      params.set(key, String(value));
    }
  }
  const queryString = params.toString();
  return queryString ? `${BASE_URL}${path}?${queryString}` : `${BASE_URL}${path}`;
}

// The single place that knows about VITE_API_BASE_URL, sends the JWT
// cookie (credentials: "include"), and unwraps the locked
// { success, data } / { success: false, error } shape from
// implementation-plan.md. Nothing above this layer touches fetch or the
// response envelope directly — see conventions.md's API-client layer.
// `query` centralizes GET param serialization here too (first real need:
// GET /users' search/filter/sort/pagination params) rather than each
// <resource>.api.ts file hand-building its own query string.
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetch(buildUrl(path, options.query), {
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
