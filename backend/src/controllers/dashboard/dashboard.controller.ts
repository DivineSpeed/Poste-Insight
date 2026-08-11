import type { Request, Response } from "express";
import { ERROR_CODES } from "../../lib/errorCodes";
import { AppError } from "../../lib/errors";
import { resolveOfficeIdFilter } from "../../lib/officeScope";
import type { Granularity } from "../../services/metrics/metrics.service";
import * as metricsService from "../../services/metrics/metrics.service";
import * as officeService from "../../services/office/office.service";
import { GRANULARITY_DAILY_MAX_DAYS, GRANULARITY_MONTHLY_MAX_DAYS } from "./dashboard.constants";
import { networkDashboardQuerySchema, officeDashboardQuerySchema } from "./dashboard.controller.schemas";

// modules.md: "auto-selected from the chosen date range... manual override
// available." An explicit ?granularity= always wins; otherwise the range's
// length picks daily/monthly/yearly.
function resolveGranularity(from: string, to: string, requested?: Granularity): Granularity {
  if (requested) {
    return requested;
  }
  const days = Math.round((new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000) + 1;
  if (days <= GRANULARITY_DAILY_MAX_DAYS) {
    return "daily";
  }
  if (days <= GRANULARITY_MONTHLY_MAX_DAYS) {
    return "monthly";
  }
  return "yearly";
}

// Office view (modules.md module C) — an Office Manager's own office
// (locked) or an Administrator drilled in from the network view. Stat
// cards, Performance/QoS trend, the QoS network-average overlay (same
// query as the office's own QoS trend, called with officeId: null), and
// the day-of-week peak-activity chart.
export async function getOfficeDashboard(req: Request, res: Response): Promise<void> {
  const query = officeDashboardQuerySchema.parse(req.query);
  const officeId = resolveOfficeIdFilter(req, query.officeId);
  if (!officeId) {
    throw new AppError(400, ERROR_CODES.OFFICE_REQUIRED, "officeId is required");
  }

  const office = await officeService.getOfficeById(officeId);
  if (!office) {
    throw new AppError(404, ERROR_CODES.OFFICE_NOT_FOUND, "Office not found");
  }

  const granularity = resolveGranularity(query.from, query.to, query.granularity);

  const [statCardsResult, performanceTrend, qosTrend, networkAverageTrend, peakActivity] = await Promise.all([
    metricsService.computeStatCards(officeId, query.from, query.to),
    metricsService.computePerformanceSeries(officeId, query.from, query.to, granularity),
    metricsService.computeQosSeries(officeId, query.from, query.to, granularity),
    metricsService.computeQosSeries(null, query.from, query.to, granularity),
    metricsService.computePeakActivity(officeId, query.from, query.to),
  ]);

  res.json({
    success: true,
    data: {
      office,
      period: { from: query.from, to: query.to, granularity, previous: statCardsResult.previousPeriod },
      statCards: statCardsResult.statCards,
      csiBreakdown: statCardsResult.csiBreakdown,
      trend: { performance: performanceTrend, qualityOfService: qosTrend },
      networkAverageTrend,
      peakActivity,
    },
  });
}

// Network view (modules.md module C) — Administrator's default landing.
// Aggregate trend across every office, its own period-over-period deltas
// (computeNetworkDeltas), and the ranking table. No peak-activity chart —
// module C only gives that to the office view.
export async function getNetworkDashboard(req: Request, res: Response): Promise<void> {
  const query = networkDashboardQuerySchema.parse(req.query);
  const granularity = resolveGranularity(query.from, query.to, query.granularity);

  const [performanceTrend, qosTrend, deltasResult, ranking] = await Promise.all([
    metricsService.computePerformanceSeries(null, query.from, query.to, granularity),
    metricsService.computeQosSeries(null, query.from, query.to, granularity),
    metricsService.computeNetworkDeltas(query.from, query.to),
    metricsService.computeRanking(query.from, query.to, query.sortBy),
  ]);

  res.json({
    success: true,
    data: {
      period: { from: query.from, to: query.to, granularity, previous: deltasResult.previousPeriod },
      trend: { performance: performanceTrend, qualityOfService: qosTrend },
      deltas: deltasResult.deltas,
      ranking,
    },
  });
}
