import nodemailer from "nodemailer";
import { env } from "../../config/env";
import { accountCreatedTemplate, passwordResetTemplate } from "./client.templates";

// Cached the same way lib/prisma.ts caches its client — one transporter for
// the process, not re-created per call.
const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
});

async function sendMail(to: string, subject: string, text: string): Promise<void> {
  await transporter.sendMail({ from: env.SMTP_FROM, to, subject, text });
}

// modules.md module B: the auto-generated password is never shown in the
// UI, only emailed — these are the two places that happens (account
// creation, admin-triggered reset).
export async function sendAccountCreatedEmail(to: string, fullName: string, password: string): Promise<void> {
  const { subject, text } = accountCreatedTemplate({ fullName, email: to, password });
  await sendMail(to, subject, text);
}

export async function sendPasswordResetEmail(to: string, fullName: string, password: string): Promise<void> {
  const { subject, text } = passwordResetTemplate({ fullName, password });
  await sendMail(to, subject, text);
}
