import { describe, expect, it } from "vitest";
import { getAnomalies, getKpis, getOffices, getPredictions } from "./client";
import { BiApiUnreachableError, fetchFromBiApi } from "./client.http";

// mock-bi-api's generated history is anchored to "today" at generation
// time, not a fixed calendar year — compute test ranges relative to now
// instead of a literal that would drift out of range over time.
function daysAgo(n: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - n);
  return date.toISOString().slice(0, 10);
}

// mock-bi-api's generated forecast is anchored to "today" the same way, but
// forward instead of back — mirrors daysAgo() above for /predictions.
function daysFromNow(n: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

// Runs against the real mock-bi-api service (reachable on the Docker
// network as configured by BI_API_BASE_URL) rather than a mocked fetch —
// proves the client actually speaks the real contract, headers included.
describe("getOffices", () => {
  it("fetches and validates the real /bureaus response from mock-bi-api", async () => {
    const offices = await getOffices();

    expect(offices).toHaveLength(100);
    expect(offices[0]).toMatchObject({
      id: expect.any(String),
      name: expect.any(String),
    });
    expect(offices.some((office) => office.region === null)).toBe(true);
  });
});

describe("fetchFromBiApi", () => {
  it("throws a BiApiUnreachableError on a non-OK response", async () => {
    // dataRefresh.service.ts (US-17) narrows on this specific error class
    // to decide BI_API_UNREACHABLE vs letting an unrelated failure surface
    // as the generic INTERNAL_ERROR instead — a plain Error wouldn't be
    // distinguishable from that unrelated case.
    await expect(fetchFromBiApi("/this-path-does-not-exist")).rejects.toThrow(BiApiUnreachableError);
    await expect(fetchFromBiApi("/this-path-does-not-exist")).rejects.toThrow(/failed: 404/);
  });
});

describe("getKpis", () => {
  it("fetches and validates real /kpis rows from mock-bi-api", async () => {
    const rows = await getKpis({ from: daysAgo(400), to: daysAgo(395) });

    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]).toMatchObject({
      periodStart: expect.any(String),
      officeId: expect.any(String),
      clientsCount: expect.any(Number),
    });
  });

  it("narrows results with officeId", async () => {
    const rows = await getKpis({ officeId: "bureau-001", from: daysAgo(400), to: daysAgo(370) });

    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.officeId).toBe("bureau-001");
    }
  });

  it("aggregates when granularity=monthly", async () => {
    const daily = await getKpis({ officeId: "bureau-001", from: daysAgo(400), to: daysAgo(370), granularity: "daily" });
    const monthly = await getKpis({
      officeId: "bureau-001",
      from: daysAgo(400),
      to: daysAgo(370),
      granularity: "monthly",
    });

    expect(monthly.length).toBeGreaterThan(0);
    expect(monthly.length).toBeLessThan(daily.length);
  });
});

describe("getPredictions", () => {
  it("fetches and validates real /predictions rows from mock-bi-api", async () => {
    const rows = await getPredictions({ from: daysFromNow(0), to: daysFromNow(5) });

    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]).toMatchObject({
      periodStart: expect.any(String),
      officeId: expect.any(String),
      metric: expect.any(String),
      predictedValue: expect.any(Number),
    });
    // confidenceLow/High are transformed to a consistent number|null (never
    // undefined) regardless of whether mock-bi-api sent an explicit null or
    // omitted the key — see client.schemas.ts's predictionRowSchema.
    for (const row of rows) {
      expect(row.confidenceLow === null || typeof row.confidenceLow === "number").toBe(true);
      expect(row.confidenceHigh === null || typeof row.confidenceHigh === "number").toBe(true);
    }
  });

  it("narrows results with officeId", async () => {
    const rows = await getPredictions({ officeId: "bureau-001", from: daysFromNow(0), to: daysFromNow(10) });

    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.officeId).toBe("bureau-001");
    }
  });

  it("aggregates when granularity=monthly", async () => {
    const daily = await getPredictions({
      officeId: "bureau-001",
      from: daysFromNow(0),
      to: daysFromNow(60),
      granularity: "daily",
    });
    const monthly = await getPredictions({
      officeId: "bureau-001",
      from: daysFromNow(0),
      to: daysFromNow(60),
      granularity: "monthly",
    });

    expect(monthly.length).toBeGreaterThan(0);
    expect(monthly.length).toBeLessThan(daily.length);
  });
});

describe("getAnomalies", () => {
  it("fetches and validates real /anomalies rows from mock-bi-api", async () => {
    const rows = await getAnomalies();

    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]).toMatchObject({
      id: expect.any(String),
      occurredAt: expect.any(String),
      officeId: expect.any(String),
      anomalyScore: expect.any(Number),
    });
  });

  it("narrows results with officeId", async () => {
    const rows = await getAnomalies({ officeId: "bureau-003" });

    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.officeId).toBe("bureau-003");
    }
  });
});
