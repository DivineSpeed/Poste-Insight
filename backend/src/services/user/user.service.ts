import type { Prisma, User, UserRole } from "@prisma/client";
import { sendAccountCreatedEmail, sendPasswordResetEmail } from "../../clients/mail/client";
import { ERROR_CODES } from "../../lib/errorCodes";
import { AppError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { normalizeEmail } from "../../lib/normalizeEmail";
import { resolvePagination } from "../../lib/pagination";
import { generatePassword, hashPassword } from "../../lib/password";
import { buildRevealUrl } from "../../lib/passwordRevealToken";
import { prisma } from "../../lib/prisma";
import { issueRevealToken } from "../passwordReveal/passwordReveal.service";

// Never select passwordHash/sessionVersion out to a controller response —
// the former is a secret, the latter is an internal auth-mechanism detail
// nothing in module B's UI needs to see.
const USER_PUBLIC_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  officeId: true,
  isActive: true,
  passwordResetRequested: true,
  passwordResetRequestedAt: true,
} as const;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof USER_PUBLIC_SELECT }>;

function userNotFoundError(): AppError {
  return new AppError(404, ERROR_CODES.USER_NOT_FOUND, "User not found");
}

async function findUserOrThrow(id: string): Promise<User> {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    throw userNotFoundError();
  }
  return user;
}

// Guards against the three ways an Admin action could lock everyone out
// permanently (no self-signup, hard delete, no restore) — confirmed with
// the user before building this, since none of this is specified in the
// docs. Covers deactivate/force-logout/delete, and editUser's role
// downgrade away from ADMIN (functionally equivalent to the other three
// for lockout purposes, added on review).
function assertNotSelf(actingUserId: string, targetUserId: string, action: string): void {
  if (actingUserId === targetUserId) {
    throw new AppError(400, ERROR_CODES.CANNOT_ACT_ON_SELF, `You can't ${action} your own account`);
  }
}

async function assertNotLastActiveAdmin(target: Pick<User, "role" | "isActive">): Promise<void> {
  if (target.role !== "ADMIN" || !target.isActive) {
    return;
  }
  const activeAdminCount = await prisma.user.count({ where: { role: "ADMIN", isActive: true } });
  if (activeAdminCount <= 1) {
    throw new AppError(400, ERROR_CODES.LAST_ADMIN, "Can't remove the last active Admin account");
  }
}

// modules.md module B: officeId is set only for OFFICE_MANAGER, and must
// reference a real Office row — checked explicitly (not left to the FK
// constraint) so a bad id surfaces as a clean AppError, not a raw Prisma
// error leaking to the client.
async function validateOfficeAssignment(role: UserRole, officeId: string | null | undefined): Promise<string | null> {
  if (role === "ADMIN") {
    if (officeId) {
      throw new AppError(
        400,
        ERROR_CODES.OFFICE_NOT_ALLOWED_FOR_ADMIN,
        "An Admin account can't be assigned an office",
      );
    }
    return null;
  }

  if (!officeId) {
    throw new AppError(400, ERROR_CODES.OFFICE_REQUIRED, "An office manager account must be assigned an office");
  }
  const office = await prisma.office.findUnique({ where: { id: officeId } });
  if (!office) {
    throw new AppError(404, ERROR_CODES.OFFICE_NOT_FOUND, "The specified office doesn't exist");
  }
  return officeId;
}

export interface ListUsersParams {
  search?: string;
  role?: UserRole;
  officeId?: string;
  isActive?: boolean;
  page?: number;
  pageSize?: number;
  sortBy?: "fullName" | "email" | "role" | "isActive";
  sortOrder?: "asc" | "desc";
}

export async function listUsers(
  params: ListUsersParams,
): Promise<{ users: PublicUser[]; total: number; page: number; pageSize: number }> {
  const { page, pageSize, skip, take } = resolvePagination(params);

  const where: Prisma.UserWhereInput = {
    ...(params.role ? { role: params.role } : {}),
    ...(params.officeId ? { officeId: params.officeId } : {}),
    ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
    ...(params.search
      ? {
          OR: [
            { fullName: { contains: params.search, mode: "insensitive" } },
            { email: { contains: params.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { [params.sortBy ?? "fullName"]: params.sortOrder ?? "asc" },
      skip,
      take,
      select: USER_PUBLIC_SELECT,
    }),
    prisma.user.count({ where }),
  ]);

  return { users, total, page, pageSize };
}

export interface CreateUserInput {
  email: string;
  fullName: string;
  officeId?: string | null;
}

// Account creation only ever produces an Office Manager (supervisor-
// directed restriction, modules.md module B) — no role param to accept.
export async function createUser(input: CreateUserInput): Promise<PublicUser> {
  const email = normalizeEmail(input.email);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError(409, ERROR_CODES.EMAIL_IN_USE, "This email is already in use");
  }

  const officeId = await validateOfficeAssignment("OFFICE_MANAGER", input.officeId);

  const password = generatePassword();
  const passwordHash = await hashPassword(password);

  const user = await prisma.user.create({
    data: { email, fullName: input.fullName, role: "OFFICE_MANAGER", officeId, passwordHash },
    select: USER_PUBLIC_SELECT,
  });

  // The generated password above is never shown or emailed — it's a real,
  // login-capable credential from the moment the account exists (no
  // pending/unactivated state), but nobody actually learns it until the
  // reveal link below is redeemed, which overwrites it with a fresh one
  // (regeneratePassword, the same mechanism resetPassword uses) and shows
  // *that* one instead. The account is durably created either way — a
  // flaky mail server shouldn't roll back a real DB write.
  try {
    const token = await issueRevealToken(user.id);
    await sendAccountCreatedEmail(user.email, user.fullName, buildRevealUrl(token));
  } catch (error) {
    logger.error({ err: error, userId: user.id }, "Failed to send account-created email");
  }

  return user;
}

export interface EditUserInput {
  fullName: string;
  role: UserRole;
  officeId?: string | null;
}

export async function editUser(id: string, input: EditUserInput, actingUserId: string): Promise<PublicUser> {
  const currentUser = await findUserOrThrow(id);

  // Supervisor-directed restriction (modules.md module B): an Office
  // Manager can never become an Admin, via Create or Edit. An existing
  // Admin submitting role unchanged (still "ADMIN") isn't a promotion, so
  // it isn't blocked here — only the OFFICE_MANAGER -> ADMIN transition is.
  if (currentUser.role === "OFFICE_MANAGER" && input.role === "ADMIN") {
    throw new AppError(400, ERROR_CODES.ADMIN_PROMOTION_NOT_ALLOWED, "Office Manager accounts can't be promoted to Admin");
  }

  const officeId = await validateOfficeAssignment(input.role, input.officeId);

  // A role change away from ADMIN removes that account's admin privileges
  // just as effectively as deactivating or deleting it — same two guards,
  // only when the edit is actually a downgrade (an ADMIN staying ADMIN, or
  // any other role change, isn't a lockout risk).
  if (currentUser.role === "ADMIN" && input.role !== "ADMIN") {
    if (actingUserId === id) {
      throw new AppError(400, ERROR_CODES.CANNOT_ACT_ON_SELF, "You can't change your own role away from Admin");
    }
    await assertNotLastActiveAdmin(currentUser);
  }

  return prisma.user.update({
    where: { id },
    data: { fullName: input.fullName, role: input.role, officeId },
    select: USER_PUBLIC_SELECT,
  });
}

export async function setActive(id: string, isActive: boolean, actingUserId: string): Promise<PublicUser> {
  const user = await findUserOrThrow(id);

  if (!isActive) {
    assertNotSelf(actingUserId, id, "deactivate");
    await assertNotLastActiveAdmin(user);
    return prisma.user.update({
      where: { id },
      data: { isActive: false, sessionVersion: { increment: 1 } },
      select: USER_PUBLIC_SELECT,
    });
  }

  return prisma.user.update({ where: { id }, data: { isActive: true }, select: USER_PUBLIC_SELECT });
}

export async function forceLogout(id: string, actingUserId: string): Promise<PublicUser> {
  await findUserOrThrow(id);
  assertNotSelf(actingUserId, id, "force-logout");

  return prisma.user.update({
    where: { id },
    data: { sessionVersion: { increment: 1 } },
    select: USER_PUBLIC_SELECT,
  });
}

// The actual generate+hash+update mechanics, shared by createUser's initial
// (never-shown) password and by the reveal-token redemption flow
// (controllers/passwordReveal/passwordReveal.controller.ts) — the one place
// a password is ever actually regenerated. No email here; the caller owns
// what happens with the plaintext.
export async function regeneratePassword(id: string): Promise<{ user: PublicUser; password: string }> {
  await findUserOrThrow(id);

  const password = generatePassword();
  const passwordHash = await hashPassword(password);

  const user = await prisma.user.update({
    where: { id },
    data: { passwordHash },
    select: USER_PUBLIC_SELECT,
  });

  return { user, password };
}

// The Admin-triggered "Reset password" action (Users list) — no longer
// regenerates immediately. It emails a reveal link (same mechanism as
// account creation); the password itself only changes once that link is
// redeemed. passwordResetRequested is cleared here, at the Admin's own
// trigger, not deferred to redemption — the flag tracks whether an Admin
// has acted, and a link that later expires unused doesn't mean the Admin
// didn't already respond.
export async function resetPassword(id: string): Promise<PublicUser> {
  const user = await findUserOrThrow(id);

  const updated = await prisma.user.update({
    where: { id },
    data: { passwordResetRequested: false, passwordResetRequestedAt: null },
    select: USER_PUBLIC_SELECT,
  });

  try {
    const token = await issueRevealToken(id);
    await sendPasswordResetEmail(user.email, user.fullName, buildRevealUrl(token));
  } catch (error) {
    logger.error({ err: error, userId: user.id }, "Failed to send password-reset email");
  }

  return updated;
}

export async function deleteUser(id: string, actingUserId: string): Promise<void> {
  const user = await findUserOrThrow(id);
  assertNotSelf(actingUserId, id, "delete");
  await assertNotLastActiveAdmin(user);

  // recipientUserId-based Notification rows cascade automatically (real FK,
  // onDelete: Cascade — schema.prisma). The PASSWORD_RESET polymorphic
  // pointer isn't a real FK, so Postgres can't cascade it — deleted
  // explicitly, same transaction, per conventions.md's Data integrity table.
  await prisma.$transaction([
    prisma.notification.deleteMany({ where: { sourceType: "PASSWORD_RESET", sourceId: id } }),
    prisma.user.delete({ where: { id } }),
  ]);
}

export interface UserDetail {
  user: PublicUser;
  activityLog: Array<{ id: string; eventType: string; occurredAt: Date }>;
}

export async function getUserDetail(id: string): Promise<UserDetail> {
  const user = await prisma.user.findUnique({ where: { id }, select: USER_PUBLIC_SELECT });
  if (!user) {
    throw userNotFoundError();
  }

  // Matches sprint-1/sequence/sequence.md's findByEmailSnapshot — the log
  // has no FK to User by design (survives a hard delete), so history is
  // found by matching the account's *current* email, not a join.
  const activityLog = await prisma.authActivityLog.findMany({
    where: { emailSnapshot: user.email },
    orderBy: { occurredAt: "desc" },
    select: { id: true, eventType: true, occurredAt: true },
  });

  return { user, activityLog };
}
