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

export const createUserSchema = z.object({
  email: z.string().email(),
  fullName: z.string().trim().min(1),
  role: z.nativeEnum(USER_ROLE),
  officeId: officeIdField,
});

export const editUserSchema = z.object({
  fullName: z.string().trim().min(1),
  role: z.nativeEnum(USER_ROLE),
  officeId: officeIdField,
});

export const setActiveSchema = z.object({
  isActive: z.boolean(),
});
