import type { Request, Response } from "express";
import * as passwordRevealService from "../../services/passwordReveal/passwordReveal.service";
import * as userService from "../../services/user/user.service";
import { redeemPasswordRevealTokenSchema, regeneratePasswordRevealSessionSchema } from "./passwordReveal.controller.schemas";

// Public — the recipient has no session yet (a brand-new account, or a
// locked-out user mid-reset). Consumes the token (single-use, throws if
// invalid/expired), regenerates the password via the same mechanism
// user.service.ts's resetPassword used to run immediately, and issues a
// short-lived PasswordRevealSession so the page can call /regenerate again
// a few times — the plaintext password is returned once per call and never
// persisted or logged.
export async function redeem(req: Request, res: Response): Promise<void> {
  const { token } = redeemPasswordRevealTokenSchema.parse(req.body);
  const { userId } = await passwordRevealService.consumeRevealToken(token);
  const { user, password } = await userService.regeneratePassword(userId);
  const sessionToken = await passwordRevealService.issueRevealSession(userId);

  res.json({ success: true, data: { email: user.email, fullName: user.fullName, password, sessionToken } });
}

// Public — gated by the short-lived session issued from redeem() above, not
// by the (already-consumed, single-use) original link. Lets the reveal page
// regenerate a fresh password more than once without that link becoming
// reusable.
export async function regenerate(req: Request, res: Response): Promise<void> {
  const { sessionToken } = regeneratePasswordRevealSessionSchema.parse(req.body);
  const { userId } = await passwordRevealService.validateRevealSession(sessionToken);
  const { user, password } = await userService.regeneratePassword(userId);

  res.json({ success: true, data: { email: user.email, fullName: user.fullName, password } });
}
