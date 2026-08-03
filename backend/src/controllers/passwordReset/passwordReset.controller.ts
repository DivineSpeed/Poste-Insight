import type { Request, Response } from "express";
import * as passwordResetService from "../../services/passwordReset/passwordReset.service";
import { requestPasswordResetSchema } from "./passwordReset.controller.schemas";

export async function requestReset(req: Request, res: Response): Promise<void> {
  const { email } = requestPasswordResetSchema.parse(req.body);
  await passwordResetService.requestPasswordReset(email);
  res.json({ success: true, data: null });
}
