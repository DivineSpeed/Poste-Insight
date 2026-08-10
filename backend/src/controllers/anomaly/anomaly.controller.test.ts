import { EventEmitter } from "node:events";
import type { Anomaly, User, UserRole } from "@prisma/client";
import type { Request, Response } from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app";
import { AUTH_COOKIE_NAME } from "../../lib/authCookie";
import { publish } from "../../lib/eventBus";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { upsertAnomalies } from "../../services/anomaly/anomaly.service";
import { syncOfficesFromBiApi } from "../../services/office/office.service";
import { stream } from "./anomaly.controller";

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
  await upsertAnomalies([
    { id: "anm-office-1", occurredAt: "2026-01-01", officeId: "bureau-001", anomalyScore: 0.7, details: {} },
    { id: "anm-office-2", occurredAt: "2026-01-02", officeId: "bureau-002", anomalyScore: 0.7, details: {} },
  ]);
  // upsertAnomalies never touches analysisStatus — mark both COMPLETED so
  // list/detail actually surface them (module I: a still-PENDING anomaly
  // is invisible everywhere until analysis finishes).
  await prisma.anomaly.updateMany({
    where: { id: { in: ["anm-office-1", "anm-office-2"] } },
    data: { analysisStatus: "COMPLETED" },
  });
});

describe("GET /anomalies", () => {
  it("rejects an unauthenticated request", async () => {
    const response = await request(app).get("/anomalies");
    expect(response.status).toBe(401);
  });

  it("scopes an Office Manager to their own office, ignoring an officeId override attempt", async () => {
    await createUserInDb("manager@example.com", "OFFICE_MANAGER", "bureau-001");
    const cookie = await loginCookie("manager@example.com");

    const response = await request(app).get("/anomalies?officeId=bureau-002").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.data.anomalies.map((a: { id: string }) => a.id)).toEqual(["anm-office-1"]);
  });

  it("returns every anomaly for an Admin by default, honoring an officeId filter when given", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const all = await request(app).get("/anomalies").set("Cookie", cookie);
    expect(all.body.data.total).toBe(2);

    const filtered = await request(app).get("/anomalies?officeId=bureau-002").set("Cookie", cookie);
    expect(filtered.body.data.anomalies.map((a: { id: string }) => a.id)).toEqual(["anm-office-2"]);
  });

  it("filters by severity (repeated query param) and by date range together", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");
    await prisma.anomaly.update({ where: { id: "anm-office-1" }, data: { severity: "HIGH" } });
    await prisma.anomaly.update({ where: { id: "anm-office-2" }, data: { severity: "LOW" } });

    const bySeverity = await request(app).get("/anomalies?severity=HIGH").set("Cookie", cookie);
    expect(bySeverity.body.data.anomalies.map((a: { id: string }) => a.id)).toEqual(["anm-office-1"]);

    const byDateRange = await request(app).get("/anomalies?from=2026-01-02&to=2026-01-02").set("Cookie", cookie);
    expect(byDateRange.body.data.anomalies.map((a: { id: string }) => a.id)).toEqual(["anm-office-2"]);
  });

  it("serializes anomalyScore as a JSON number, not Prisma Decimal's default string", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/anomalies").set("Cookie", cookie);
    for (const anomaly of response.body.data.anomalies as { anomalyScore: unknown }[]) {
      expect(typeof anomaly.anomalyScore).toBe("number");
    }
  });

  it("never lists a still-PENDING anomaly", async () => {
    await upsertAnomalies([
      { id: "anm-pending", occurredAt: "2026-01-03", officeId: "bureau-001", anomalyScore: 0.7, details: {} },
    ]);
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/anomalies").set("Cookie", cookie);
    expect(response.body.data.anomalies.map((a: { id: string }) => a.id)).not.toContain("anm-pending");
  });
});

describe("GET /anomalies/:id", () => {
  it("returns 404 for a non-existent anomaly", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/anomalies/does-not-exist").set("Cookie", cookie);
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("ANOMALY_NOT_FOUND");
  });

  it("returns 403 when an Office Manager requests another office's anomaly", async () => {
    await createUserInDb("manager@example.com", "OFFICE_MANAGER", "bureau-001");
    const cookie = await loginCookie("manager@example.com");

    const response = await request(app).get("/anomalies/anm-office-2").set("Cookie", cookie);
    expect(response.status).toBe(403);
  });

  it("returns 200 when an Office Manager requests their own office's anomaly", async () => {
    await createUserInDb("manager@example.com", "OFFICE_MANAGER", "bureau-001");
    const cookie = await loginCookie("manager@example.com");

    const response = await request(app).get("/anomalies/anm-office-1").set("Cookie", cookie);
    expect(response.status).toBe(200);
    expect(response.body.data.anomaly.id).toBe("anm-office-1");
  });

  it("returns 200 for an Admin requesting any office's anomaly", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/anomalies/anm-office-2").set("Cookie", cookie);
    expect(response.status).toBe(200);
  });

  it("returns 404 for a still-PENDING anomaly, same as a non-existent one", async () => {
    await upsertAnomalies([
      { id: "anm-pending", occurredAt: "2026-01-03", officeId: "bureau-001", anomalyScore: 0.7, details: {} },
    ]);
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/anomalies/anm-pending").set("Cookie", cookie);
    expect(response.status).toBe(404);
  });
});

// A live SSE connection never completes its response, so driving this
// through supertest (which waits for the response to end) would hang —
// same reasoning as lib/sse.test.ts, exercised directly with a mock
// Request/Response instead of a real HTTP round trip.
function createMockResponse() {
  const mocks = { writeHead: vi.fn(), flushHeaders: vi.fn(), write: vi.fn(), end: vi.fn() };
  return { res: mocks as unknown as Response, mocks };
}

function createMockRequest(user: User): { req: Request; emitClose: () => void } {
  const emitter = new EventEmitter();
  const req = Object.assign(emitter, { user }) as unknown as Request;
  return { req, emitClose: () => emitter.emit("close") };
}

async function getAnomaly(id: string): Promise<Anomaly> {
  return prisma.anomaly.findUniqueOrThrow({ where: { id } });
}

describe("GET /anomalies/stream (controller-level, see note above)", () => {
  it("only sends anomaly.flagged events for the connected Office Manager's own office", async () => {
    const manager = { role: "OFFICE_MANAGER", officeId: "bureau-001" } as User;
    const { req } = createMockRequest(manager);
    const { res, mocks } = createMockResponse();

    stream(req, res);
    publish("anomaly.flagged", await getAnomaly("anm-office-1"));
    publish("anomaly.flagged", await getAnomaly("anm-office-2"));

    expect(mocks.write).toHaveBeenCalledWith(expect.stringContaining('"id":"anm-office-1"'));
    expect(mocks.write).not.toHaveBeenCalledWith(expect.stringContaining('"id":"anm-office-2"'));
  });

  it("sends every office's anomaly.flagged events for an Admin", async () => {
    const admin = { role: "ADMIN", officeId: null } as User;
    const { req } = createMockRequest(admin);
    const { res, mocks } = createMockResponse();

    stream(req, res);
    publish("anomaly.flagged", await getAnomaly("anm-office-1"));
    publish("anomaly.flagged", await getAnomaly("anm-office-2"));

    expect(mocks.write).toHaveBeenCalledWith(expect.stringContaining('"id":"anm-office-1"'));
    expect(mocks.write).toHaveBeenCalledWith(expect.stringContaining('"id":"anm-office-2"'));
  });

  it("stops receiving events once the request closes", async () => {
    const admin = { role: "ADMIN", officeId: null } as User;
    const { req, emitClose } = createMockRequest(admin);
    const { res, mocks } = createMockResponse();

    stream(req, res);
    emitClose();
    mocks.write.mockClear();
    publish("anomaly.flagged", await getAnomaly("anm-office-1"));

    expect(mocks.write).not.toHaveBeenCalled();
    expect(mocks.end).toHaveBeenCalled();
  });
});
