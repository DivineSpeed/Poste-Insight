import type { Request } from "express";
import { requireUser } from "./requireUser";

// An Office Manager's own officeId always wins over any client-supplied officeId query param —
// never trust client-supplied scoping for a role meant to be locked to one office.
export function resolveOfficeIdFilter(req: Request, requestedOfficeId?: string): string | undefined {
  const user = requireUser(req);
  return user.role === "OFFICE_MANAGER" ? (user.officeId ?? undefined) : requestedOfficeId;
}
