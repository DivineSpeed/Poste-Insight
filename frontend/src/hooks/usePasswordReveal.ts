import { useMutation } from "@tanstack/react-query";
import * as passwordRevealApi from "../api/passwordReveal.api";

// The initial redeem (PasswordRevealPage.tsx) deliberately does NOT use a
// useMutation hook — it's fired from a mount effect, and a mutation's own
// internal subscription can lose track of that specific call under React 18
// StrictMode's dev-only effect double-invoke (confirmed empirically; see
// PasswordRevealPage.tsx's comment). This hook only covers the Regenerate
// button, which is click-triggered and unaffected (StrictMode doesn't
// double-invoke event handlers) — a plain mutation, no query cache
// involved, since a revealed password is never cached/refetched.
export function useRegeneratePasswordRevealSession() {
  return useMutation({
    mutationFn: (sessionToken: string) => passwordRevealApi.regeneratePasswordRevealSession(sessionToken),
  });
}
