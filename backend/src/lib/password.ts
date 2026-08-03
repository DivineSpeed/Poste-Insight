import argon2 from "argon2";
import crypto from "node:crypto";
import { env } from "../config/env";

// The pepper is mixed in before Argon2id's own per-password salt is applied
// (modules.md module A) — a secret from the environment, never persisted
// alongside the hash itself.
function withPepper(plain: string): string {
  return `${plain}${env.PASSWORD_PEPPER}`;
}

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(withPepper(plain), { type: argon2.argon2id });
}

// Always verify via the library's own constant-time .verify() — never a
// manual string compare (modules.md's "Constant-time hash verification").
export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  return argon2.verify(hash, withPepper(plain));
}

const GENERATED_PASSWORD_LENGTH = 16;
const GENERATED_PASSWORD_CHARSET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";

// Server-generated credentials for a new/reset user (modules.md module B) —
// never typed by the Admin, never shown in the UI, only emailed. Built on
// crypto.randomInt (CSPRNG, unbiased) rather than Math.random.
export function generatePassword(): string {
  let password = "";
  for (let i = 0; i < GENERATED_PASSWORD_LENGTH; i++) {
    password += GENERATED_PASSWORD_CHARSET[crypto.randomInt(GENERATED_PASSWORD_CHARSET.length)];
  }
  return password;
}
