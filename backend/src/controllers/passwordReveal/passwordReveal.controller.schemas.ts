import { z } from "zod";

// Not shared with the frontend (conventions.md's schema-generation table) —
// the token comes from a URL query param the reveal page reads itself, not
// a form field a user types and a Zod-driven rule needs to validate.
export const redeemPasswordRevealTokenSchema = z.object({
  token: z.string().min(1),
});

export const regeneratePasswordRevealSessionSchema = z.object({
  sessionToken: z.string().min(1),
});
