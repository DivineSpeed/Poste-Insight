import { publish } from "../../lib/eventBus";
import { normalizeEmail } from "../../lib/normalizeEmail";
import { prisma } from "../../lib/prisma";

// modules.md module B: no self-service reset, no email sent to the
// requester — this only flips a flag + timestamp (drives the Admin-facing
// badge) and notifies Admins. Recipient resolution + the actual
// Notification write live in notification.service.ts (module F), reached
// via the event bus — not duplicated here.
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email: normalizeEmail(email) } });

  // Same generic response either way regardless of what happens below —
  // never reveal whether the email matches an account (refinement.md's
  // documented exception for this use case).
  if (!user) {
    return;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordResetRequested: true, passwordResetRequestedAt: new Date() },
  });

  publish("password_reset.requested", { id: user.id, email: user.email, fullName: user.fullName });
}
