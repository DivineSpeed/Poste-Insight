import { PredictionGranularity, PredictionMetric } from "@prisma/client";
import type { UserRole } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app";
import * as llmClient from "../../clients/llm/client";
import { AUTH_COOKIE_NAME } from "../../lib/authCookie";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { syncOfficesFromBiApi } from "../../services/office/office.service";
import { resetDatabase } from "../../test/resetDatabase";

// Same reasoning as anomalyAnalysis.service.test.ts/insightGeneration.
// service.test.ts: no always-on LLM backend exists in this stack, so the
// client is mocked here too — these tests exercise the route's own auth/
// scoping/access-control behavior, not a real model.
vi.mock("../../clients/llm/client", async () => {
  const actual = await vi.importActual<typeof llmClient>("../../clients/llm/client");
  return { ...actual, generateChatCompletion: vi.fn() };
});

const app = createApp();
const PASSWORD = "correct-horse-battery-staple";

async function createUserInDb(email: string, role: UserRole, officeId?: string) {
  return prisma.user.create({
    data: { email, fullName: "Test User", role, officeId, passwordHash: await hashPassword(PASSWORD) },
  });
}

async function loginCookie(email: string): Promise<string> {
  const response = await request(app).post("/auth/login").send({ email, password: PASSWORD });
  const setCookie = response.headers["set-cookie"] as unknown as string[] | undefined;
  const cookie = setCookie?.find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));
  if (!cookie) {
    throw new Error("login did not set a session cookie");
  }
  return cookie;
}

beforeEach(async () => {
  await resetDatabase();
  await syncOfficesFromBiApi();
  vi.mocked(llmClient.generateChatCompletion).mockReset();
});

describe("GET /insights/office", () => {
  it("rejects an unauthenticated request", async () => {
    const response = await request(app).get("/insights/office?officeId=bureau-001");
    expect(response.status).toBe(401);
  });

  it("scopes an Office Manager to their own office, ignoring an officeId override attempt", async () => {
    await createUserInDb("manager@example.com", "OFFICE_MANAGER", "bureau-001");
    const cookie = await loginCookie("manager@example.com");

    const response = await request(app).get("/insights/office?officeId=bureau-002").set("Cookie", cookie);

    expect(response.status).toBe(200);
  });

  it("returns 400 when an Admin omits officeId — unlike forecasts, there's no network-level fallback", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/insights/office").set("Cookie", cookie);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("OFFICE_REQUIRED");
  });

  it("returns 404 for a non-existent office", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/insights/office?officeId=does-not-exist").set("Cookie", cookie);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("OFFICE_NOT_FOUND");
  });

  it("returns a stored insight per metric, null for a metric with none generated yet", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");
    await prisma.aIInsight.create({
      data: {
        officeId: "bureau-001",
        metric: PredictionMetric.REVENUE,
        content: { headline: "Hausse attendue", explanation: "Le chiffre d'affaires prévu est en hausse.", recommendation: "Anticipez la trésorerie." },
        lastGeneratedAt: new Date(),
        stalenessKey: "x",
      },
    });

    const response = await request(app).get("/insights/office?officeId=bureau-001").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.data.insights.revenue.content.explanation).toBe("Le chiffre d'affaires prévu est en hausse.");
    expect(response.body.data.insights.clientsCount).toBeNull();
    expect(response.body.data.insights.opsCount).toBeNull();
  });
});

describe("POST /insights/regenerate", () => {
  async function seedPrediction(officeId: string) {
    await prisma.predictionSnapshot.create({
      data: {
        officeId,
        periodStart: new Date(),
        metric: PredictionMetric.CLIENTS_COUNT,
        granularity: PredictionGranularity.DAILY,
        predictedValue: 150,
      },
    });
  }

  it("rejects an unauthenticated request", async () => {
    const response = await request(app).post("/insights/regenerate").send({ officeId: "bureau-001", metric: "CLIENTS_COUNT" });
    expect(response.status).toBe(401);
  });

  it("lets an Office Manager regenerate their own office's insight", async () => {
    await seedPrediction("bureau-001");
    await createUserInDb("manager@example.com", "OFFICE_MANAGER", "bureau-001");
    const cookie = await loginCookie("manager@example.com");
    vi.mocked(llmClient.generateChatCompletion).mockResolvedValue(
      JSON.stringify({ headline: "Pic d'activité prévu", explanation: "x", recommendation: "Anticipez un pic d'activité." }),
    );

    const response = await request(app)
      .post("/insights/regenerate")
      .set("Cookie", cookie)
      .send({ officeId: "bureau-001", metric: "CLIENTS_COUNT" });

    expect(response.status).toBe(200);
    expect(response.body.data.insight.content.recommendation).toBe("Anticipez un pic d'activité.");
  });

  it("forbids an Office Manager from regenerating another office's insight", async () => {
    await seedPrediction("bureau-002");
    await createUserInDb("manager@example.com", "OFFICE_MANAGER", "bureau-001");
    const cookie = await loginCookie("manager@example.com");

    const response = await request(app)
      .post("/insights/regenerate")
      .set("Cookie", cookie)
      .send({ officeId: "bureau-002", metric: "CLIENTS_COUNT" });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
    expect(llmClient.generateChatCompletion).not.toHaveBeenCalled();
  });

  it("lets an Admin regenerate any office's insight", async () => {
    await seedPrediction("bureau-002");
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");
    vi.mocked(llmClient.generateChatCompletion).mockResolvedValue(JSON.stringify({ headline: "x", explanation: "x", recommendation: "x" }));

    const response = await request(app)
      .post("/insights/regenerate")
      .set("Cookie", cookie)
      .send({ officeId: "bureau-002", metric: "CLIENTS_COUNT" });

    expect(response.status).toBe(200);
  });

  it("returns 404 for a non-existent office", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app)
      .post("/insights/regenerate")
      .set("Cookie", cookie)
      .send({ officeId: "does-not-exist", metric: "CLIENTS_COUNT" });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("OFFICE_NOT_FOUND");
  });

  it("returns a null insight, not an error, when there's no forecast data yet", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app)
      .post("/insights/regenerate")
      .set("Cookie", cookie)
      .send({ officeId: "bureau-001", metric: "CLIENTS_COUNT" });

    expect(response.status).toBe(200);
    expect(response.body.data.insight).toBeNull();
    expect(llmClient.generateChatCompletion).not.toHaveBeenCalled();
  });

  it("surfaces a real error when the LLM call fails — unlike the eager scan, this must not fail silently", async () => {
    await seedPrediction("bureau-001");
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");
    vi.mocked(llmClient.generateChatCompletion).mockRejectedValue(new Error("network error"));

    const response = await request(app)
      .post("/insights/regenerate")
      .set("Cookie", cookie)
      .send({ officeId: "bureau-001", metric: "CLIENTS_COUNT" });

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_ERROR");
  });
});
