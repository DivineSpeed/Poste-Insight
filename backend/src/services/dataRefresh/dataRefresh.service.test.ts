import { beforeEach, describe, expect, it, vi } from "vitest";
import { BiApiUnreachableError } from "../../clients/biApi/client.http";
import { AppError } from "../../lib/errors";

const { refreshKpiRollingWindow } = vi.hoisted(() => ({ refreshKpiRollingWindow: vi.fn() }));
vi.mock("../kpi/kpi.service", () => ({ refreshKpiRollingWindow }));

const { refreshPredictions } = vi.hoisted(() => ({ refreshPredictions: vi.fn() }));
vi.mock("../prediction/prediction.service", () => ({ refreshPredictions }));

// dataRefresh.controller.test.ts covers auth/role gating and the route
// actually wiring up to this service — this file is the branch-logic
// coverage that comment already assumed existed.
import { triggerRefresh } from "./dataRefresh.service";

beforeEach(() => {
  refreshKpiRollingWindow.mockReset().mockResolvedValue(undefined);
  refreshPredictions.mockReset().mockResolvedValue(undefined);
});

describe("triggerRefresh", () => {
  it("refreshes both KPIs and predictions — the same pairing the recurring poll job uses", async () => {
    await triggerRefresh();

    expect(refreshKpiRollingWindow).toHaveBeenCalledTimes(1);
    expect(refreshPredictions).toHaveBeenCalledTimes(1);
  });

  it("translates a BiApiUnreachableError from either refresh into BI_API_UNREACHABLE", async () => {
    refreshKpiRollingWindow.mockRejectedValue(new BiApiUnreachableError("unreachable"));

    await expect(triggerRefresh()).rejects.toMatchObject({ code: "BI_API_UNREACHABLE", statusCode: 502 } satisfies Partial<AppError>);
  });

  it("propagates any other error as-is, not mislabeled as a BI/ML outage", async () => {
    refreshPredictions.mockRejectedValue(new Error("db failure mid-upsert"));

    await expect(triggerRefresh()).rejects.toThrow("db failure mid-upsert");
  });

  it("treats a trigger received while one is already in flight as a no-op, not a second concurrent run", async () => {
    let resolveFirstRefresh!: () => void;
    refreshKpiRollingWindow.mockReturnValue(new Promise<void>((resolve) => (resolveFirstRefresh = resolve)));

    const firstCall = triggerRefresh();
    const secondCall = triggerRefresh();

    await Promise.resolve();
    // The no-op response still accurately reports a refresh in flight —
    // it just doesn't trigger a second one.
    expect((await secondCall).isRefreshing).toBe(true);
    expect(refreshKpiRollingWindow).toHaveBeenCalledTimes(1);

    resolveFirstRefresh();
    await firstCall;
  });
});
