import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "./app";

const app = createApp();

// generate-kpis.ts/generate-anomalies.ts anchor their 2-year window to
// "today" at generation time, not a fixed calendar year — these tests
// compute dates the same way, relative to now, rather than a literal that
// would drift out of the generated range over time (CLAUDE.md's rule on
// test fixtures with dates that will eventually go stale).
function daysAgo(n: number): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - n);
  return date;
}

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

describe("GET /bureaus", () => {
  it("rejects a request with no X-API-Key", async () => {
    const response = await request(app).get("/bureaus");
    expect(response.status).toBe(401);
  });

  it("rejects a request with the wrong X-API-Key", async () => {
    const response = await request(app).get("/bureaus").set("X-API-Key", "wrong-key");
    expect(response.status).toBe(401);
  });

  it("returns all 100 offices with a valid X-API-Key", async () => {
    const response = await request(app).get("/bureaus").set("X-API-Key", process.env.BI_API_KEY ?? "");

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(100);
    expect(response.body[0]).toMatchObject({ id: expect.any(String), name: expect.any(String) });
  });
});

describe("GET /health", () => {
  it("doesn't require an API key", async () => {
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });
});

const API_KEY = process.env.BI_API_KEY ?? "";

describe("GET /kpis", () => {
  it("rejects a request with no X-API-Key", async () => {
    const response = await request(app).get("/kpis").query({ from: "2024-01-01", to: "2024-01-31" });
    expect(response.status).toBe(401);
  });

  it("rejects a request with the wrong X-API-Key", async () => {
    const response = await request(app)
      .get("/kpis")
      .query({ from: "2024-01-01", to: "2024-01-31" })
      .set("X-API-Key", "wrong-key");
    expect(response.status).toBe(401);
  });

  it("returns daily rows with a valid X-API-Key", async () => {
    const response = await request(app)
      .get("/kpis")
      .query({ from: formatDateOnly(daysAgo(400)), to: formatDateOnly(daysAgo(395)) })
      .set("X-API-Key", API_KEY);

    expect(response.status).toBe(200);
    expect(response.body.length).toBeGreaterThan(0);
    expect(response.body[0]).toMatchObject({
      period_start: expect.any(String),
      bureau_id: expect.any(String),
      clients_count: expect.any(Number),
    });
  });

  it("filters by bureau_id", async () => {
    const response = await request(app)
      .get("/kpis")
      .query({ bureau_id: "bureau-001", from: formatDateOnly(daysAgo(400)), to: formatDateOnly(daysAgo(370)) })
      .set("X-API-Key", API_KEY);

    expect(response.status).toBe(200);
    expect(response.body.length).toBeGreaterThan(0);
    for (const row of response.body) {
      expect(row.bureau_id).toBe("bureau-001");
    }
  });

  it("aggregates to monthly granularity", async () => {
    // A fixed day-of-month range (1st-20th) well within the generated
    // 2-year history (~400 days back), so it never crosses a month
    // boundary regardless of which day the test happens to run on.
    const anchor = daysAgo(400);
    const monthStart = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1));
    const monthMidEnd = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 20));

    const daily = await request(app)
      .get("/kpis")
      .query({
        bureau_id: "bureau-001",
        from: formatDateOnly(monthStart),
        to: formatDateOnly(monthMidEnd),
        granularity: "daily",
      })
      .set("X-API-Key", API_KEY);
    const monthly = await request(app)
      .get("/kpis")
      .query({
        bureau_id: "bureau-001",
        from: formatDateOnly(monthStart),
        to: formatDateOnly(monthMidEnd),
        granularity: "monthly",
      })
      .set("X-API-Key", API_KEY);

    expect(monthly.body).toHaveLength(1);
    const dailySum = daily.body.reduce((sum: number, row: { clients_count: number }) => sum + row.clients_count, 0);
    expect(monthly.body[0].clients_count).toBe(dailySum);
    expect(monthly.body[0].period_start).toBe(formatDateOnly(monthStart));
  });

  it("rejects hourly granularity", async () => {
    const response = await request(app)
      .get("/kpis")
      .query({ from: "2024-01-01", to: "2024-01-05", granularity: "hourly" })
      .set("X-API-Key", API_KEY);

    expect(response.status).toBe(400);
  });

  it("returns null wait/processing times on a zero-activity day", async () => {
    // bureau-001's zero-activity day is deterministic: dayOffset = (1*13) % 730 = 13
    // days after generation's history start, i.e. within a wide enough window.
    const response = await request(app)
      .get("/kpis")
      .query({ bureau_id: "bureau-001", from: "2000-01-01", to: "2100-01-01" })
      .set("X-API-Key", API_KEY);

    const zeroDay = response.body.find((row: { clients_count: number }) => row.clients_count === 0);
    expect(zeroDay).toMatchObject({ avg_wait_time_min: null, avg_processing_time_min: null, avg_parcel_delay_days: null });
  });

  it("returns null complaints_count for an untracked office (bureau-010)", async () => {
    const response = await request(app)
      .get("/kpis")
      .query({ bureau_id: "bureau-010", from: formatDateOnly(daysAgo(400)), to: formatDateOnly(daysAgo(370)) })
      .set("X-API-Key", API_KEY);

    expect(response.body.length).toBeGreaterThan(0);
    for (const row of response.body) {
      expect(row.complaints_count).toBeNull();
    }
  });
});

describe("GET /anomalies", () => {
  it("rejects a request with no X-API-Key", async () => {
    const response = await request(app).get("/anomalies");
    expect(response.status).toBe(401);
  });

  it("rejects a request with the wrong X-API-Key", async () => {
    const response = await request(app).get("/anomalies").set("X-API-Key", "wrong-key");
    expect(response.status).toBe(401);
  });

  it("returns all anomalies with a valid X-API-Key and no filters", async () => {
    const response = await request(app).get("/anomalies").set("X-API-Key", API_KEY);

    expect(response.status).toBe(200);
    expect(response.body.length).toBeGreaterThan(0);
    expect(response.body[0]).toMatchObject({
      id: expect.any(String),
      occurred_at: expect.any(String),
      bureau_id: expect.any(String),
      anomaly_score: expect.any(Number),
      details: expect.any(Object),
    });
  });

  it("filters by bureau_id", async () => {
    const response = await request(app).get("/anomalies").query({ bureau_id: "bureau-003" }).set("X-API-Key", API_KEY);

    expect(response.status).toBe(200);
    for (const row of response.body) {
      expect(row.bureau_id).toBe("bureau-003");
    }
  });

  it("does not pre-filter by anomaly_score — both sides of the ~0.5 cutoff are present", async () => {
    const response = await request(app).get("/anomalies").set("X-API-Key", API_KEY);

    expect(response.body.some((row: { anomaly_score: number }) => row.anomaly_score < 0.5)).toBe(true);
    expect(response.body.some((row: { anomaly_score: number }) => row.anomaly_score >= 0.5)).toBe(true);
  });
});
