import crypto from "node:crypto";

// Shared by every short-lived, hashed-at-rest secret this app issues
// (password-reveal links, password-reveal regenerate sessions) — a
// high-entropy random value, not a low-entropy human secret, so a fast hash
// is deliberately used instead of Argon2id (see PasswordRevealToken's
// schema.prisma comment for the full reasoning).
export function generateOpaqueToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString("base64url");
}

export function hashOpaqueToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
