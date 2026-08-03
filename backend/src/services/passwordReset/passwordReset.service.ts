import { normalizeEmail } from "../../lib/normalizeEmail";
import { prisma } from "../../lib/prisma";

// modules.md module B: no self-service reset, no email sent to the
// requester — this only flips a flag + timestamp (drives the Admin-facing
// badge) and notifies Admins. The Notification row is written directly
// here rather than through module F's event bus, which doesn't exist yet
// (deferred to when anomaly.flagged also needs it — see changelog.md).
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

  const admins = await prisma.user.findMany({ where: { role: "ADMIN", isActive: true } });
  if (admins.length === 0) {
    return;
  }

  await prisma.notification.createMany({
    data: admins.map((admin) => ({
      recipientUserId: admin.id,
      sourceType: "PASSWORD_RESET" as const,
      sourceId: user.id,
      message: `${user.fullName} (${user.email}) a demandé une réinitialisation de mot de passe`,
    })),
  });
}
