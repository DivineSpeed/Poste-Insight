import type { User } from "@prisma/client";

// Populated by requireAuth — read by any controller/middleware downstream
// of it, so this lives in a shared types/ file rather than next to
// requireAuth itself.
declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export {};
