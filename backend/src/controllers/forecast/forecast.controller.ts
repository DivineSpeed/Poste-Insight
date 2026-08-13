import { PredictionMetric } from "@prisma/client";
import type { Request, Response } from "express";
import { ERROR_CODES } from "../../lib/errorCodes";
import { AppError } from "../../lib/errors";
import { resolveOfficeIdFilter } from "../../lib/officeScope";
import * as forecastService from "../../services/forecast/forecast.service";
import * as metricsService from "../../services/metrics/metrics.service";
import type { PredictedChangeSignal } from "../../services/metrics/metrics.service";
import * as officeService from "../../services/office/office.service";
import { officeForecastQuerySchema } from "./forecast.controller.schemas";

interface PredictedChangeSignals {
  clientsCount: PredictedChangeSignal;
  revenue: PredictedChangeSignal;
  opsCount: PredictedChangeSignal;
}

// H's predicted-change/decline signal, all three metrics — feeds D's
// per-tab callouts (e.g. the revenue-decline banner on the Revenue tab).
// officeId: null aggregates across every office, same convention
// metricsService's own functions already use.
async function computePredictedChangeSignals(officeId: string | null): Promise<PredictedChangeSignals> {
  const [clientsCount, revenue, opsCount] = await Promise.all([
    metricsService.computePredictedChangeSignal(officeId, PredictionMetric.CLIENTS_COUNT),
    metricsService.computePredictedChangeSignal(officeId, PredictionMetric.REVENUE),
    metricsService.computePredictedChangeSignal(officeId, PredictionMetric.OPS_COUNT),
  ]);
  return { clientsCount, revenue, opsCount };
}

// Office view (modules.md module D) — an Office Manager's own office
// (locked) or an Administrator drilled in from the network view. The full
// stored forecast window (daily near-term + monthly out to the horizon) per
// metric, plus the predicted-change/decline signal per metric.
export async function getOfficeForecast(req: Request, res: Response): Promise<void> {
  const query = officeForecastQuerySchema.parse(req.query);
  const officeId = resolveOfficeIdFilter(req, query.officeId);
  if (!officeId) {
    throw new AppError(400, ERROR_CODES.OFFICE_REQUIRED, "officeId is required");
  }

  const office = await officeService.getOfficeById(officeId);
  if (!office) {
    throw new AppError(404, ERROR_CODES.OFFICE_NOT_FOUND, "Office not found");
  }

  const [forecast, predictedChangeSignals] = await Promise.all([
    forecastService.getOfficeForecast(officeId),
    computePredictedChangeSignals(officeId),
  ]);

  res.json({ success: true, data: { office, forecast, predictedChangeSignals } });
}

// Network view (modules.md module D) — Administrator's default landing.
// Network-wide summed forecast trend per metric (no confidence band, see
// forecast.service.ts), the network-wide predicted-change/decline signal
// per metric, and the Revenue tab's leaderboard (Phase 3C: every office's
// own predicted-change signal, ranked — the frontend reads from either end
// for "top predicted growth" vs "top predicted decline").
export async function getNetworkForecast(_req: Request, res: Response): Promise<void> {
  const [forecast, predictedChangeSignals, revenueChangeRanking] = await Promise.all([
    forecastService.getNetworkForecast(),
    computePredictedChangeSignals(null),
    metricsService.computePredictedChangeRanking(PredictionMetric.REVENUE),
  ]);

  res.json({ success: true, data: { forecast, predictedChangeSignals, revenueChangeRanking } });
}
