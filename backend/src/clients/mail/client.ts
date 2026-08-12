import nodemailer from "nodemailer";
import { env } from "../../config/env";
import { LOGO_CID, LOGO_PATH } from "./client.constants";
import { accountCreatedTemplate, passwordResetTemplate } from "./client.templates";

// Cached the same way lib/prisma.ts caches its client — one transporter for
// the process, not re-created per call.
const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
});

// Every HTML email uses the same branded shell (client.templates.ts), which
// always references the logo via cid:LOGO_CID — so the attachment is always
// included whenever html is present, not decided per call site.
async function sendMail(to: string, subject: string, text: string, html?: string): Promise<void> {
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    text,
    ...(html ? { html, attachments: [{ filename: "logo.png", path: LOGO_PATH, cid: LOGO_CID }] } : {}),
  });
}

// modules.md module B: the auto-generated password is never shown in the
// UI or emailed — these are the two places (account creation, admin-
// triggered reset) that instead email a single-use reveal link, which the
// recipient redeems to have a fresh password generated and shown to them
// once (see services/passwordReveal/, controllers/passwordReveal/).
export async function sendAccountCreatedEmail(to: string, fullName: string, revealUrl: string): Promise<void> {
  const { subject, text, html } = accountCreatedTemplate({ fullName, revealUrl });
  await sendMail(to, subject, text, html);
}

export async function sendPasswordResetEmail(to: string, fullName: string, revealUrl: string): Promise<void> {
  const { subject, text, html } = passwordResetTemplate({ fullName, revealUrl });
  await sendMail(to, subject, text, html);
}
