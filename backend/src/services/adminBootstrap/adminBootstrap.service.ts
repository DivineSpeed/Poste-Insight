import { env } from "../../config/env";
import { normalizeEmail } from "../../lib/normalizeEmail";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";

// modules.md module G: no self-signup exists anywhere in this app, so the
// very first Admin account has to come from somewhere. Reads
// ADMIN_EMAIL/ADMIN_PASSWORD from env and creates that exact account if it
// doesn't already exist yet — idempotent across restarts.
export async function seedBootstrapAdmin(): Promise<void> {
  const email = normalizeEmail(env.ADMIN_EMAIL);
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return;
  }

  const passwordHash = await hashPassword(env.ADMIN_PASSWORD);
  await prisma.user.create({
    data: {
      email,
      passwordHash,
      fullName: "Administrator",
      role: "ADMIN",
    },
  });
}
