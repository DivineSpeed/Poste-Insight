import crypto from "node:crypto";

// Shared by every short-lived, hashed-at-rest secret this app issues — a high-entropy random
// value, not a low-entropy human secret, so a fast hash suffices instead of Argon2id.
export function generateOpaqueToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString("base64url");
}

export function hashOpaqueToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
