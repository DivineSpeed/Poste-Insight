import { env } from "../config/env";

// Mailpit's REST API lives on its web port (8025, fixed — reached
// container-to-container on the Docker network, same as SMTP_HOST already
// is for actual delivery). Shared by every test that verifies mail was
// actually sent against the real Mailpit service rather than a mock.
const MAILPIT_API_BASE = `http://${env.SMTP_HOST}:8025/api/v1`;

interface MailpitMessageSummary {
  ID: string;
}

export interface MailpitMessageDetail {
  Subject: string;
  Text: string;
  HTML: string;
}

export async function clearMailpitInbox(): Promise<void> {
  await fetch(`${MAILPIT_API_BASE}/messages`, { method: "DELETE" });
}

export async function latestMailpitMessageTo(recipient: string): Promise<MailpitMessageDetail> {
  const searchResponse = await fetch(
    `${MAILPIT_API_BASE}/search?query=${encodeURIComponent(`to:${recipient}`)}`,
  );
  const searchResult = (await searchResponse.json()) as { messages: MailpitMessageSummary[] };
  const [latest] = searchResult.messages;
  if (!latest) {
    throw new Error(`No Mailpit message found for ${recipient}`);
  }

  const detailResponse = await fetch(`${MAILPIT_API_BASE}/message/${latest.ID}`);
  return detailResponse.json() as Promise<MailpitMessageDetail>;
}
