import type { UserRole } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { AUTH_COOKIE_NAME } from "../../lib/authCookie";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { upsertKpiSnapshots } from "../../services/kpi/kpi.service";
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

beforeEach(async () => {
  await resetDatabase();
  await syncOfficesFromBiApi();
  await upsertKpiSnapshots([
    {
      periodStart: "2026-01-01",
      officeId: "bureau-001",
      clientsCount: 100,
      opsCount: 150,
      revenue: 1000,
      avgWaitTimeMin: 10,
      avgProcessingTimeMin: 5,
      parcelVolume: 50,
      avgParcelDelayDays: 1,
      delayedParcelCount: 5,
      activeAgentsCount: 4,
      complaintsCount: 2,
    },
    {
      periodStart: "2026-01-01",
      officeId: "bureau-002",
      clientsCount: 50,
      opsCount: 80,
      revenue: 500,
      avgWaitTimeMin: 20,
      avgProcessingTimeMin: 10,
      parcelVolume: 30,
      avgParcelDelayDays: 1,
      delayedParcelCount: 3,
      activeAgentsCount: 2,
      complaintsCount: 1,
    },
  ]);
});

describe("GET /dashboard/office", () => {
  it("rejects an unauthenticated request", async () => {
    const response = await request(app).get("/dashboard/office?officeId=bureau-001&from=2026-01-01&to=2026-01-01");
    expect(response.status).toBe(401);
  });

  it("scopes an Office Manager to their own office, ignoring an officeId override attempt", async () => {
    await createUserInDb("manager@example.com", "OFFICE_MANAGER", "bureau-001");
    const cookie = await loginCookie("manager@example.com");

    const response = await request(app).get("/dashboard/office?officeId=bureau-002&from=2026-01-01&to=2026-01-01").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.data.office.id).toBe("bureau-001");
    expect(response.body.data.statCards.clientsCount.value).toBe(100);
  });

  it("returns 400 when an Admin omits officeId", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/dashboard/office?from=2026-01-01&to=2026-01-01").set("Cookie", cookie);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("OFFICE_REQUIRED");
  });

  it("lets an Admin view any office via officeId", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/dashboard/office?officeId=bureau-002&from=2026-01-01&to=2026-01-01").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.data.office.id).toBe("bureau-002");
    expect(response.body.data.statCards.clientsCount.value).toBe(50);
  });

  it("returns 404 for a non-existent office", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/dashboard/office?officeId=does-not-exist&from=2026-01-01&to=2026-01-01").set("Cookie", cookie);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("OFFICE_NOT_FOUND");
  });

  it("returns 400 when from is after to", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/dashboard/office?officeId=bureau-001&from=2026-01-05&to=2026-01-01").set("Cookie", cookie);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("auto-selects daily granularity for a short range and honors an explicit override", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const auto = await request(app).get("/dashboard/office?officeId=bureau-001&from=2026-01-01&to=2026-01-01").set("Cookie", cookie);
    expect(auto.body.data.period.granularity).toBe("daily");

    const overridden = await request(app)
      .get("/dashboard/office?officeId=bureau-001&from=2026-01-01&to=2026-01-01&granularity=monthly")
      .set("Cookie", cookie);
    expect(overridden.body.data.period.granularity).toBe("monthly");
  });

  it("includes the network-average trend and peak-activity chart", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/dashboard/office?officeId=bureau-001&from=2026-01-01&to=2026-01-01").set("Cookie", cookie);

    expect(response.body.data.networkAverageTrend).toHaveLength(1);
    expect(response.body.data.peakActivity).toHaveLength(1);
  });

  it("includes the CSI breakdown and the workload/clients-per-agent stat cards", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/dashboard/office?officeId=bureau-001&from=2026-01-01&to=2026-01-01").set("Cookie", cookie);

    // bureau-001: opsCount 150 / activeAgentsCount 4 = 37.5, clientsCount 100 / 4 = 25.
    expect(response.body.data.statCards.workloadPerAgent.value).toBeCloseTo(37.5);
    expect(response.body.data.statCards.clientsPerAgent.value).toBeCloseTo(25);
    expect(response.body.data.csiBreakdown.complaint.rawValue).not.toBeNull();
    expect(response.body.data.csiBreakdown.complaint.weight).toBeGreaterThan(0);
  });

  it("includes the previous period's dates alongside the current range", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/dashboard/office?officeId=bureau-001&from=2026-01-01&to=2026-01-02").set("Cookie", cookie);

    expect(response.body.data.period.previous).toEqual({ from: "2025-12-30", to: "2025-12-31" });
  });
});

describe("GET /dashboard/network", () => {
  it("rejects a non-Admin (Office Manager)", async () => {
    await createUserInDb("manager@example.com", "OFFICE_MANAGER", "bureau-001");
    const cookie = await loginCookie("manager@example.com");

    const response = await request(app).get("/dashboard/network?from=2026-01-01&to=2026-01-01").set("Cookie", cookie);

    expect(response.status).toBe(403);
  });

  it("returns the network-wide aggregate trend, deltas, and ranking for an Admin", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/dashboard/network?from=2026-01-01&to=2026-01-01").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.data.trend.performance[0].clientsCount).toBe(150);
    expect(response.body.data.deltas.clientsCount.value).toBe(150);
    expect(response.body.data.ranking.map((row: { officeId: string }) => row.officeId)).toEqual(["bureau-001", "bureau-002"]);
  });

  it("honors an explicit sortBy for the ranking table", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/dashboard/network?from=2026-01-01&to=2026-01-01&sortBy=clientsCount").set("Cookie", cookie);

    expect(response.body.data.ranking.map((row: { officeId: string }) => row.officeId)).toEqual(["bureau-001", "bureau-002"]);
  });

  it("includes the previous period's dates alongside the current range, same as the office view", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/dashboard/network?from=2026-01-01&to=2026-01-02").set("Cookie", cookie);

    expect(response.body.data.period.previous).toEqual({ from: "2025-12-30", to: "2025-12-31" });
  });
});
