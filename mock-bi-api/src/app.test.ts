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

// generate-predictions.ts anchors its 180-day forward window to "today" at
// generation time the same way — mirrors daysAgo() above for the forecast
// side instead of the history side.
function daysFromNow(n: number): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + n);
  return date;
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

describe("GET /predictions", () => {
  it("rejects a request with no X-API-Key", async () => {
    const response = await request(app).get("/predictions").query({ from: "2024-01-01", to: "2024-01-31" });
    expect(response.status).toBe(401);
  });

  it("rejects a request with the wrong X-API-Key", async () => {
    const response = await request(app)
      .get("/predictions")
      .query({ from: "2024-01-01", to: "2024-01-31" })
      .set("X-API-Key", "wrong-key");
    expect(response.status).toBe(401);
  });

  it("returns daily rows with a valid X-API-Key", async () => {
    const response = await request(app)
      .get("/predictions")
      .query({ from: formatDateOnly(daysFromNow(0)), to: formatDateOnly(daysFromNow(5)) })
      .set("X-API-Key", API_KEY);

    expect(response.status).toBe(200);
    expect(response.body.length).toBeGreaterThan(0);
    expect(response.body[0]).toMatchObject({
      period_start: expect.any(String),
      bureau_id: expect.any(String),
      metric: expect.any(String),
      predicted_value: expect.any(Number),
    });
  });

  it("filters by bureau_id", async () => {
    const response = await request(app)
      .get("/predictions")
      .query({ bureau_id: "bureau-001", from: formatDateOnly(daysFromNow(0)), to: formatDateOnly(daysFromNow(10)) })
      .set("X-API-Key", API_KEY);

    expect(response.body.length).toBeGreaterThan(0);
    for (const row of response.body) {
      expect(row.bureau_id).toBe("bureau-001");
    }
  });

  it("filters by metric", async () => {
    const response = await request(app)
      .get("/predictions")
      .query({ metric: "revenue", from: formatDateOnly(daysFromNow(0)), to: formatDateOnly(daysFromNow(5)) })
      .set("X-API-Key", API_KEY);

    expect(response.body.length).toBeGreaterThan(0);
    for (const row of response.body) {
      expect(row.metric).toBe("revenue");
    }
  });

  it("aggregates predicted_value by summing daily rows, and combines confidence bounds via sqrt-sum-of-squares", async () => {
    // Anchor at day 35 (comfortably mid-window): a full calendar month
    // around it always stays inside [today, today+179] — see
    // aggregatePredictionRows.ts's own reasoning for why this can't just
    // sum the daily bounds directly.
    const anchor = daysFromNow(35);
    const monthStart = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0));

    const daily = await request(app)
      .get("/predictions")
      .query({
        bureau_id: "bureau-001",
        metric: "clients_count",
        from: formatDateOnly(monthStart),
        to: formatDateOnly(monthEnd),
        granularity: "daily",
      })
      .set("X-API-Key", API_KEY);
    const monthly = await request(app)
      .get("/predictions")
      .query({
        bureau_id: "bureau-001",
        metric: "clients_count",
        from: formatDateOnly(monthStart),
        to: formatDateOnly(monthEnd),
        granularity: "monthly",
      })
      .set("X-API-Key", API_KEY);

    expect(monthly.body).toHaveLength(1);

    const dailyRows: { predicted_value: number; confidence_low: number; confidence_high: number }[] = daily.body;
    const expectedSum = dailyRows.reduce((sum, row) => sum + row.predicted_value, 0);
    expect(monthly.body[0].predicted_value).toBeCloseTo(expectedSum, 1);
    expect(monthly.body[0].period_start).toBe(formatDateOnly(monthStart));

    // bureau-001 is a TOP_PERFORMER (not divisible by 8), so it always has
    // a confidence band — every daily row has real, non-null bounds here.
    const expectedHalfWidth = Math.sqrt(
      dailyRows.reduce((sum, row) => {
        const halfWidth = (row.confidence_high - row.confidence_low) / 2;
        return sum + halfWidth * halfWidth;
      }, 0),
    );
    expect(monthly.body[0].confidence_high - monthly.body[0].predicted_value).toBeCloseTo(expectedHalfWidth, 0);
    expect(monthly.body[0].predicted_value - monthly.body[0].confidence_low).toBeCloseTo(expectedHalfWidth, 0);
  });

  it("nulls the confidence band for an office with no confidence data (bureau-008), at both grains", async () => {
    const daily = await request(app)
      .get("/predictions")
      .query({
        bureau_id: "bureau-008",
        metric: "clients_count",
        from: formatDateOnly(daysFromNow(0)),
        to: formatDateOnly(daysFromNow(10)),
        granularity: "daily",
      })
      .set("X-API-Key", API_KEY);
    const monthly = await request(app)
      .get("/predictions")
      .query({
        bureau_id: "bureau-008",
        metric: "clients_count",
        from: formatDateOnly(daysFromNow(0)),
        to: formatDateOnly(daysFromNow(10)),
        granularity: "monthly",
      })
      .set("X-API-Key", API_KEY);

    expect(daily.body.length).toBeGreaterThan(0);
    for (const row of daily.body) {
      expect(row.confidence_low).toBeNull();
      expect(row.confidence_high).toBeNull();
    }
    expect(monthly.body.length).toBeGreaterThan(0);
    for (const row of monthly.body) {
      expect(row.confidence_low).toBeNull();
      expect(row.confidence_high).toBeNull();
    }
  });
});
