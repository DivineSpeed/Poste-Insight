import type { Request } from "express";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { emailRateLimitKey, loginRateLimitByEmail, loginRateLimitByIp } from "./rateLimit";

function fakeRequest(body: unknown): Request {
  return { body } as unknown as Request;
}

describe("emailRateLimitKey", () => {
  it("normalizes case and surrounding whitespace", () => {
    expect(emailRateLimitKey(fakeRequest({ email: "  Admin@Example.com  " }))).toBe("admin@example.com");
  });

  it("falls back to a fixed key when the body has no usable email", () => {
    expect(emailRateLimitKey(fakeRequest({}))).toBe("unknown");
    expect(emailRateLimitKey(fakeRequest(undefined))).toBe("unknown");
  });
});

// Deliberately its own file/app instance, not sharing one with
// auth.controller.test.ts — the two limiters below are module-level
// singletons (correct for the real, single long-lived app in production),
// so every test in a given file shares the same in-memory counters. This
// file exists specifically to trip them; auth.controller.test.ts stays
// under the threshold on purpose (see its own comment).
function buildTestApp() {
  const app = express();
  app.use(express.json());
  app.post("/login", loginRateLimitByIp, loginRateLimitByEmail, (_req, res) => {
    res.status(401).json({ success: false, error: { message: "invalid", code: "INVALID_CREDENTIALS" } });
  });
  return app;
}

describe("login rate limiting", () => {
  it("blocks after 5 failed attempts from the same IP, even across different emails", async () => {
    const app = buildTestApp();

    for (let i = 0; i < 5; i++) {
      const response = await request(app)
        .post("/login")
        .send({ email: `user-${i}@example.com`, password: "wrong" });
      expect(response.status).toBe(401);
    }

    const sixth = await request(app).post("/login").send({ email: "user-6@example.com", password: "wrong" });

    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe("RATE_LIMITED");
  });
});
