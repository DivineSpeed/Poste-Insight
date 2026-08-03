import jwt from "jsonwebtoken";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { env } from "../config/env";

// { sub, role, sv: sessionVersion } — the exact shape locked in
// modules.md module A / sprint-1/class/class.md's AuthController.
const jwtPayloadSchema = z.object({
  sub: z.string(),
  role: z.nativeEnum(UserRole),
  sv: z.number().int(),
});

export type JwtPayload = z.infer<typeof jwtPayloadSchema>;

export function issueToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

// Throws (jsonwebtoken's own JsonWebTokenError/TokenExpiredError) on a
// missing, tampered, or expired token — callers treat any throw here as
// "not authenticated", never distinguishing why to the client.
export function verifyToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET);
  return jwtPayloadSchema.parse(decoded);
}
