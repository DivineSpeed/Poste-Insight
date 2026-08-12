import { PASSWORD_REVEAL_ROUTES } from "./passwordReveal.api.constants";
import { apiRequest } from "./http";

export interface RevealedPassword {
  email: string;
  fullName: string;
  password: string;
}

export interface RedeemedPasswordReveal extends RevealedPassword {
  sessionToken: string;
}

export async function redeemPasswordRevealToken(token: string): Promise<RedeemedPasswordReveal> {
  return apiRequest<RedeemedPasswordReveal>(PASSWORD_REVEAL_ROUTES.REDEEM, {
    method: "POST",
    body: { token },
  });
}

export async function regeneratePasswordRevealSession(sessionToken: string): Promise<RevealedPassword> {
  return apiRequest<RevealedPassword>(PASSWORD_REVEAL_ROUTES.REGENERATE, {
    method: "POST",
    body: { sessionToken },
  });
}
