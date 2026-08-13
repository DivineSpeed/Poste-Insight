import { PredictionGranularity, PredictionMetric } from "@prisma/client";
import type { UserRole } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { AUTH_COOKIE_NAME } from "../../lib/authCookie";
import { addDays } from "../../lib/date";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { syncOfficesFromBiApi } from "../../services/office/office.service";
import { resetDatabase } from "../../test/resetDatabase";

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

// Relative to "now" (CLAUDE.md §5), same reasoning as
// metrics.service.test.ts's computePredictedChangeSignal fixtures. The
// DAILY row's date matters (the signal sums every stored DAILY row against
// today's rolling window) — the MONTHLY row's date doesn't (only exercises
// forecast.monthly's own array, per Phase 3C the signal no longer reads
// MONTHLY at all), so it's placed well outside the daily window to make
// that separation obvious.
const dailyPeriodStart = new Date();
const monthlyPeriodStart = addDays(dailyPeriodStart, 60);

beforeEach(async () => {
  await resetDatabase();
  await syncOfficesFromBiApi();
  await prisma.predictionSnapshot.create({
    data: {
      officeId: "bureau-001",
      periodStart: dailyPeriodStart,
      metric: PredictionMetric.REVENUE,
      granularity: PredictionGranularity.DAILY,
      predictedValue: 1000,
    },
  });
  await prisma.predictionSnapshot.create({
    data: {
      officeId: "bureau-001",
      periodStart: monthlyPeriodStart,
      metric: PredictionMetric.REVENUE,
      granularity: PredictionGranularity.MONTHLY,
      predictedValue: 30000,
    },
  });
});

describe("GET /forecasts/office", () => {
  it("rejects an unauthenticated request", async () => {
    const response = await request(app).get("/forecasts/office?officeId=bureau-001");
    expect(response.status).toBe(401);
  });

  it("scopes an Office Manager to their own office, ignoring an officeId override attempt", async () => {
    await createUserInDb("manager@example.com", "OFFICE_MANAGER", "bureau-001");
    const cookie = await loginCookie("manager@example.com");

    const response = await request(app).get("/forecasts/office?officeId=bureau-002").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.data.office.id).toBe("bureau-001");
  });

  it("returns 400 when an Admin omits officeId", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/forecasts/office").set("Cookie", cookie);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("OFFICE_REQUIRED");
  });

  it("returns 404 for a non-existent office", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/forecasts/office?officeId=does-not-exist").set("Cookie", cookie);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("OFFICE_NOT_FOUND");
  });

  it("returns the stored daily/monthly forecast and the predicted-change signal, per metric", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/forecasts/office?officeId=bureau-001").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.data.forecast.revenue.daily).toHaveLength(1);
    expect(response.body.data.forecast.revenue.monthly).toHaveLength(1);
    // Only the DAILY row (1000) feeds the signal now, not the MONTHLY one (30000).
    expect(response.body.data.predictedChangeSignals.revenue.predictedValue).toBe(1000);
    // No KPI history seeded for the baseline window in this suite.
    expect(response.body.data.predictedChangeSignals.revenue.baselineValue).toBeNull();
    expect(response.body.data.predictedChangeSignals.clientsCount).toBeDefined();
    expect(response.body.data.predictedChangeSignals.opsCount).toBeDefined();
  });
});

describe("GET /forecasts/network", () => {
  it("rejects a non-Admin (Office Manager)", async () => {
    await createUserInDb("manager@example.com", "OFFICE_MANAGER", "bureau-001");
    const cookie = await loginCookie("manager@example.com");

    const response = await request(app).get("/forecasts/network").set("Cookie", cookie);

    expect(response.status).toBe(403);
  });

  it("returns the network-wide summed forecast and predicted-change signal for an Admin", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/forecasts/network").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.data.forecast.revenue.daily).toHaveLength(1);
    expect(response.body.data.forecast.revenue.daily[0]).not.toHaveProperty("confidenceLow");
    expect(response.body.data.predictedChangeSignals.revenue.predictedValue).toBe(1000);
  });

  it("includes the revenue predicted-change ranking, one row per office with prediction data", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/forecasts/network").set("Cookie", cookie);

    expect(response.body.data.revenueChangeRanking).toEqual([expect.objectContaining({ officeId: "bureau-001", predictedValue: 1000 })]);
  });
});
