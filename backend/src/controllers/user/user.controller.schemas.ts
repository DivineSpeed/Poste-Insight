import { z } from "zod";
// Not @prisma/client's own UserRole — this file is copied to the frontend
// verbatim by generate-frontend-schemas.ts, so it uses the Prisma-free
// generated mirror instead. See conventions.md's Centralized values table.
import { USER_ROLE } from "../../lib/enums.generated";

export const listUsersQuerySchema = z.object({
  search: z.string().trim().min(1).optional(),
  role: z.nativeEnum(USER_ROLE).optional(),
  officeId: z.string().min(1).optional(),
  isActive: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === "true")),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().optional(),
  sortBy: z.enum(["fullName", "email", "role", "isActive"]).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

const officeIdField = z.string().min(1).optional();

// No role field — account creation only ever produces an Office Manager
// (supervisor-directed restriction; see modules.md module B). officeId's
// requiredness is still enforced the same way it already was
// (user.service.ts's validateOfficeAssignment), unchanged.
export const createUserSchema = z.object({
  email: z.string().email(),
  fullName: z.string().trim().min(1),
  officeId: officeIdField,
});

// role still accepts both values here (unlike createUserSchema) — an
// existing Admin's own edit (name change, role submitted unchanged) has to
// round-trip through this schema. Office-Manager-to-Admin promotion is
// rejected in user.service.ts's editUser, not at the schema level, since
// that decision needs the target's *current* role, which this schema alone
// doesn't have.
export const editUserSchema = z.object({
  fullName: z.string().trim().min(1),
  role: z.nativeEnum(USER_ROLE),
  officeId: officeIdField,
});

export const setActiveSchema = z.object({
  isActive: z.boolean(),
});
