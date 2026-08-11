import { beforeEach, describe, expect, it } from "vitest";
import { getLastKpiRefreshCompletedAt } from "../../lib/kpiRefreshStatus";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { syncOfficesFromBiApi } from "../office/office.service";
import { backfillKpiHistory, refreshKpiRollingWindow, upsertKpiSnapshots } from "./kpi.service";

// KpiSnapshot.officeId is a real FK to Office — offices must exist first,
// same dependency the poll job itself respects (see index.ts wiring).
beforeEach(async () => {
  await resetDatabase();
  await syncOfficesFromBiApi();
});

describe("upsertKpiSnapshots", () => {
  it("creates a row, then updates the same row on re-upsert instead of duplicating it", async () => {
    const row = {
      periodStart: "2026-01-05",
      officeId: "bureau-001",
      clientsCount: 100,
      opsCount: 160,
      revenue: 5000,
      avgWaitTimeMin: 5,
      avgProcessingTimeMin: 3,
      parcelVolume: 40,
      avgParcelDelayDays: 1,
      delayedParcelCount: 2,
      activeAgentsCount: 4,
      complaintsCount: 1,
    };

    await upsertKpiSnapshots([row]);
    await upsertKpiSnapshots([{ ...row, clientsCount: 150 }]);

    const rows = await prisma.kpiSnapshot.findMany({ where: { officeId: "bureau-001" } });
    expect(rows).toHaveLength(1);
    expect(rows[0].clientsCount).toBe(150);
  });

  it("stores null time fields as null, not zero", async () => {
    await upsertKpiSnapshots([
      {
        periodStart: "2026-01-05",
        officeId: "bureau-001",
        clientsCount: 0,
        opsCount: 0,
        revenue: 0,
        avgWaitTimeMin: null,
        avgProcessingTimeMin: null,
        parcelVolume: 0,
        avgParcelDelayDays: null,
        delayedParcelCount: 0,
        activeAgentsCount: 4,
        complaintsCount: null,
      },
    ]);

    const snapshot = await prisma.kpiSnapshot.findFirstOrThrow({ where: { officeId: "bureau-001" } });
    expect(snapshot.avgWaitTimeMin).toBeNull();
    expect(snapshot.complaintsCount).toBeNull();
  });
});

describe("backfillKpiHistory", () => {
  // 100 offices x 730 days (73,000 rows) via the raw multi-row upsert —
  // still real Postgres I/O, so a longer-than-default timeout. Generous
  // deliberately, not just to avoid a false failure: Vitest doesn't
  // actually cancel the underlying operation on timeout, so a too-short
  // timeout lets the real upserts keep running in the background into the
  // next test/file — the same class of cross-test DB contamination
  // fileParallelism: false exists to prevent.
  it(
    "populates roughly 2 years of daily snapshots across all offices",
    async () => {
      await backfillKpiHistory();

      const count = await prisma.kpiSnapshot.count();
      // Allowing slack for the yesterday-exclusive cutoff.
      expect(count).toBeGreaterThan(100 * 700);
    },
    60000,
  );
});

describe("refreshKpiRollingWindow", () => {
  it(
    "populates only the recent rolling window, not the full history",
    async () => {
      await refreshKpiRollingWindow();

      const count = await prisma.kpiSnapshot.count();
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThan(100 * 100);
    },
    15000,
  );

  it(
    // dataRefresh.service.ts (US-17) reads this same timestamp regardless
    // of whether a cron tick or the manual trigger called this function.
    // Doesn't assert an initial null state — kpiRefreshStatus.ts's module
    // state is process-local, not reset by resetDatabase(), so an earlier
    // test in this same file may have already recorded one.
    "records the completion timestamp in kpiRefreshStatus.ts",
    async () => {
      const before = new Date();

      await refreshKpiRollingWindow();

      const recordedAt = getLastKpiRefreshCompletedAt();
      expect(recordedAt).not.toBeNull();
      expect(recordedAt!.getTime()).toBeGreaterThanOrEqual(before.getTime());
    },
    15000,
  );
});
