import type { Request } from "express";
import { requireUser } from "./requireUser";

// An Office Manager's own officeId always wins over any officeId query
// param they might pass — never trust client-supplied scoping for a role
// that's meant to be locked to one office. Shared by anomaly.controller.ts
// and dashboard.controller.ts, both of which scope a request the same way:
// an Admin may pass ?officeId=, an Office Manager's own office always
// overrides it.
export function resolveOfficeIdFilter(req: Request, requestedOfficeId?: string): string | undefined {
  const user = requireUser(req);
  return user.role === "OFFICE_MANAGER" ? (user.officeId ?? undefined) : requestedOfficeId;
}
