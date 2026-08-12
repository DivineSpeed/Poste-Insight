import { beforeEach, describe, expect, it } from "vitest";
import { clearMailpitInbox, latestMailpitMessageTo } from "../../test/mailpit";
import { sendAccountCreatedEmail, sendPasswordResetEmail } from "./client";
import { LOGO_CID } from "./client.constants";

beforeEach(async () => {
  await clearMailpitInbox();
});

describe("sendAccountCreatedEmail", () => {
  it("delivers French reveal-link copy to the real Mailpit inbox, as both text and a branded HTML body", async () => {
    await sendAccountCreatedEmail("new-user@example.com", "Jane Manager", "https://app.example.com/reveal-password?token=abc123");

    const message = await latestMailpitMessageTo("new-user@example.com");
    expect(message.Subject).toBe("Votre compte Poste Insight a été créé");
    expect(message.Text).toContain("https://app.example.com/reveal-password?token=abc123");
    expect(message.HTML).toContain("https://app.example.com/reveal-password?token=abc123");
    expect(message.HTML).toContain(`cid:${LOGO_CID}`);
  });
});

describe("sendPasswordResetEmail", () => {
  it("delivers French reset copy with the reveal link, as both text and a branded HTML body", async () => {
    await sendPasswordResetEmail("existing-user@example.com", "Jane Manager", "https://app.example.com/reveal-password?token=def456");

    const message = await latestMailpitMessageTo("existing-user@example.com");
    expect(message.Subject).toBe("Votre mot de passe Poste Insight a été réinitialisé");
    expect(message.Text).toContain("https://app.example.com/reveal-password?token=def456");
    expect(message.HTML).toContain("https://app.example.com/reveal-password?token=def456");
    expect(message.HTML).toContain(`cid:${LOGO_CID}`);
  });
});
