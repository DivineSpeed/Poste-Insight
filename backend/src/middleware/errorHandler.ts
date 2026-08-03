import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { ERROR_CODES } from "../lib/errorCodes";
import { AppError } from "../lib/errors";
import { logger } from "../lib/logger";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: { message: err.message, code: err.code },
    });
    return;
  }

  // First controller (auth.controller.ts) validating a request body with
  // Zod directly (`schema.parse(req.body)`) rather than an AppError —
  // centralized here rather than every controller catching its own
  // ZodError, same "controllers never hand-format an error response"
  // reasoning conventions.md already applies to AppError.
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        message: err.issues.map((issue) => issue.message).join(", "),
        code: ERROR_CODES.VALIDATION_ERROR,
      },
    });
    return;
  }

  logger.error({ err }, "Unhandled error");
  res.status(500).json({
    success: false,
    error: { message: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
  });
}
