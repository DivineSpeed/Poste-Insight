import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as authApi from "../api/auth.api";
import type { LoginCredentials, RequestPasswordResetInput } from "../api/auth.api";

export const SESSION_QUERY_KEY = ["session"];

// staleTime: Infinity — the session never goes stale on its own. It only
// ever changes via an explicit setQueryData: useLogin/useLogout's own
// onSuccess, or http.ts's 401 handler. No client-side polling for session
// validity — see conventions.md's Protected/role-gated routing section.
export function useSession() {
  return useQuery({
    queryKey: SESSION_QUERY_KEY,
    queryFn: authApi.getCurrentUser,
    retry: false,
    staleTime: Infinity,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (credentials: LoginCredentials) => authApi.login(credentials),
    onSuccess: (user) => {
      queryClient.setQueryData(SESSION_QUERY_KEY, user);
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => {
      queryClient.setQueryData(SESSION_QUERY_KEY, null);
    },
  });
}

export function useRequestPasswordReset() {
  return useMutation({
    mutationFn: (input: RequestPasswordResetInput) => authApi.requestPasswordReset(input),
  });
}
