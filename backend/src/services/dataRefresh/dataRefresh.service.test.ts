import { beforeEach, describe, expect, it, vi } from "vitest";
import { BiApiUnreachableError } from "../../clients/biApi/client.http";
import * as kpiService from "../kpi/kpi.service";
import { getRefreshStatus, triggerRefresh } from "./dataRefresh.service";

vi.mock("../kpi/kpi.service", () => ({ refreshKpiRollingWindow: vi.fn() }));

beforeEach(() => {
  vi.mocked(kpiService.refreshKpiRollingWindow).mockReset();
});

describe("getRefreshStatus", () => {
  it("starts with no completed refresh and isRefreshing false", () => {
    expect(getRefreshStatus()).toEqual({ lastCompletedAt: null, isRefreshing: false });
  });
});

describe("triggerRefresh", () => {
  it("calls the KPI rolling-window refresh and reports isRefreshing false once it settles", async () => {
    vi.mocked(kpiService.refreshKpiRollingWindow).mockResolvedValue(undefined);

    const status = await triggerRefresh();

    expect(kpiService.refreshKpiRollingWindow).toHaveBeenCalledTimes(1);
    expect(status.isRefreshing).toBe(false);
  });

  it("throws BI_API_UNREACHABLE when the BI/ML fetch itself fails, and still clears isRefreshing", async () => {
    vi.mocked(kpiService.refreshKpiRollingWindow).mockRejectedValue(new BiApiUnreachableError("fetch failed"));

    await expect(triggerRefresh()).rejects.toMatchObject({ statusCode: 502, code: "BI_API_UNREACHABLE" });
    expect(getRefreshStatus().isRefreshing).toBe(false);
  });

  it("lets an unrelated error (e.g. a DB failure) propagate as-is, not mislabeled as BI_API_UNREACHABLE", async () => {
    const dbError = new Error("connection terminated unexpectedly");
    vi.mocked(kpiService.refreshKpiRollingWindow).mockRejectedValue(dbError);

    await expect(triggerRefresh()).rejects.toBe(dbError);
    expect(getRefreshStatus().isRefreshing).toBe(false);
  });

  it("is a no-op, not an error, when a refresh is already in flight", async () => {
    let resolveRefresh!: () => void;
    const inFlightPromise = new Promise<void>((resolve) => {
      resolveRefresh = resolve;
    });
    vi.mocked(kpiService.refreshKpiRollingWindow).mockReturnValueOnce(inFlightPromise);

    const firstTrigger = triggerRefresh();
    await vi.waitFor(() => expect(getRefreshStatus().isRefreshing).toBe(true));

    const secondTrigger = await triggerRefresh();
    expect(secondTrigger.isRefreshing).toBe(true);
    expect(kpiService.refreshKpiRollingWindow).toHaveBeenCalledTimes(1);

    resolveRefresh();
    await firstTrigger;
  });
});
