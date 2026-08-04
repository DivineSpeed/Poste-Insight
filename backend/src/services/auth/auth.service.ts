import type { AuthEventType, User } from "@prisma/client";
import { ERROR_CODES } from "../../lib/errorCodes";
import { AppError } from "../../lib/errors";
import { issueToken } from "../../lib/jwt";
import { normalizeEmail } from "../../lib/normalizeEmail";
import { verifyPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";

export interface AuthenticatedSession {
  token: string;
  user: Pick<User, "id" | "email" | "fullName" | "role" | "officeId">;
}

// Shared by authenticate() and the GET /auth/me controller — one place that
// decides which User fields are safe to hand back to the frontend (never
// passwordHash/sessionVersion), instead of each caller picking its own set.
export function toSessionUser(user: User): AuthenticatedSession["user"] {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    officeId: user.officeId,
  };
}

async function recordAuthEvent(
  eventType: AuthEventType,
  user: Pick<User, "email" | "fullName">,
): Promise<void> {
  await prisma.authActivityLog.create({
    data: {
      eventType,
      emailSnapshot: user.email,
      fullNameSnapshot: user.fullName,
      occurredAt: new Date(),
    },
  });
}

// Order follows refinement.md's Main Scenario precisely: verify password
// (step 3) before checking isActive (step 4) — so a deactivated account
// with the *correct* password gets the distinct "deactivated" error, while
// a wrong password never reveals whether the account happens to be active.
export async function authenticate(email: string, password: string): Promise<AuthenticatedSession> {
  const user = await prisma.user.findUnique({ where: { email: normalizeEmail(email) } });

  // Unknown email: nothing to log against — see sprint-1 refinement
  // discussion. AuthActivityLog is "per user" (modules.md), and a row here
  // could never surface on any user's detail-view activity tab anyway
  // (that view finds history via findByEmailSnapshot against a real
  // account's current email). Same generic error as a wrong password
  // either way, so this doesn't leak whether the email exists.
  if (!user) {
    throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, "Invalid email or password");
  }

  const passwordValid = await verifyPassword(user.passwordHash, password);
  if (!passwordValid) {
    await recordAuthEvent("FAILED_LOGIN", user);
    throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, "Invalid email or password");
  }

  // No log written here, matching sprint-1/sequence/sequence.md's
  // "account deactivated" branch (no Log call) — distinct from both the
  // FAILED_LOGIN and LOGIN branches.
  if (!user.isActive) {
    throw new AppError(403, ERROR_CODES.ACCOUNT_DEACTIVATED, "This account has been deactivated");
  }

  const token = issueToken({ sub: user.id, role: user.role, sv: user.sessionVersion });
  await recordAuthEvent("LOGIN", user);

  return { token, user: toSessionUser(user) };
}

export async function recordLogout(user: Pick<User, "email" | "fullName">): Promise<void> {
  await recordAuthEvent("LOGOUT", user);
}
