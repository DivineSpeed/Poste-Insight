import { ERROR_CODES } from "../../lib/errorCodes";
import { AppError } from "../../lib/errors";
import { generateOpaqueToken, hashOpaqueToken } from "../../lib/opaqueToken";
import { revealSessionExpiryDate } from "../../lib/passwordRevealSession";
import { revealTokenExpiryDate } from "../../lib/passwordRevealToken";
import { prisma } from "../../lib/prisma";

// Deliberately no dependency on user.service.ts — this module only owns the
// PasswordRevealToken/PasswordRevealSession tables. user.service.ts depends on this (issue, on
// create/reset) and passwordReveal.controller.ts calls both in sequence, keeping the dependency
// direction one-way instead of a cycle.

// At most one valid link per user at a time — issuing a new one invalidates any still-outstanding
// one rather than leaving multiple simultaneously-valid links around.
export async function issueRevealToken(userId: string): Promise<string> {
  const token = generateOpaqueToken();

  await prisma.$transaction([
    prisma.passwordRevealToken.deleteMany({ where: { userId, usedAt: null } }),
    prisma.passwordRevealToken.create({
      data: { userId, tokenHash: hashOpaqueToken(token), expiresAt: revealTokenExpiryDate() },
    }),
  ]);

  return token;
}

export async function consumeRevealToken(token: string): Promise<{ userId: string }> {
  const record = await prisma.passwordRevealToken.findUnique({ where: { tokenHash: hashOpaqueToken(token) } });

  if (!record || record.usedAt) {
    throw new AppError(404, ERROR_CODES.PASSWORD_REVEAL_TOKEN_INVALID, "This link is invalid or has already been used");
  }
  if (record.expiresAt < new Date()) {
    throw new AppError(410, ERROR_CODES.PASSWORD_REVEAL_TOKEN_EXPIRED, "This link has expired");
  }

  await prisma.passwordRevealToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });

  return { userId: record.userId };
}

// Issued once a PasswordRevealToken is redeemed — lets the reveal page regenerate again a few
// times (try again until you like the result) without the emailed link itself being reusable.
// upsert on the @unique userId: a fresh redeem always replaces any still-outstanding session,
// same "at most one live grant" reasoning as issueRevealToken above.
export async function issueRevealSession(userId: string): Promise<string> {
  const sessionToken = generateOpaqueToken();

  await prisma.passwordRevealSession.upsert({
    where: { userId },
    create: { userId, sessionHash: hashOpaqueToken(sessionToken), expiresAt: revealSessionExpiryDate() },
    update: { sessionHash: hashOpaqueToken(sessionToken), expiresAt: revealSessionExpiryDate() },
  });

  return sessionToken;
}

// Unlike consumeRevealToken, this doesn't mark anything used — a session is
// valid for repeated regenerate calls until it expires, by design.
export async function validateRevealSession(sessionToken: string): Promise<{ userId: string }> {
  const record = await prisma.passwordRevealSession.findUnique({
    where: { sessionHash: hashOpaqueToken(sessionToken) },
  });

  if (!record) {
    throw new AppError(404, ERROR_CODES.PASSWORD_REVEAL_SESSION_INVALID, "This session is invalid");
  }
  if (record.expiresAt < new Date()) {
    throw new AppError(410, ERROR_CODES.PASSWORD_REVEAL_SESSION_EXPIRED, "This session has expired");
  }

  return { userId: record.userId };
}
