import { PredictionMetric } from "@prisma/client";
import type { Request, Response } from "express";
import { ERROR_CODES } from "../../lib/errorCodes";
import { AppError } from "../../lib/errors";
import { resolveOfficeIdFilter } from "../../lib/officeScope";
import { prisma } from "../../lib/prisma";
import { requireUser } from "../../lib/requireUser";
import { regenerateInsightNow } from "../../services/insight/insightGeneration.queue";
import type { InsightContent } from "../../services/insight/insightGeneration.service";
import * as officeService from "../../services/office/office.service";
import { officeInsightsQuerySchema, regenerateInsightSchema } from "./insight.controller.schemas";

type InsightMetricKey = "clientsCount" | "revenue" | "opsCount";

interface InsightResponseEntry {
  content: InsightContent;
  lastGeneratedAt: Date;
}

export type OfficeInsightsResponse = Record<InsightMetricKey, InsightResponseEntry | null>;

// AIInsight.content is a Json column, always written through
// insightGeneration.service.ts's own zod-validated upsert — this cast (not
// a re-validation) is the same "trust our own write path" pattern already
// used at this API boundary for other Prisma types (e.g. Decimal ->
// number), never applied to data we didn't write ourselves.
function toInsightContent(content: unknown): InsightContent {
  return content as InsightContent;
}

// Same enum -> response-field-name translation forecast.service.ts's own
// METRIC_KEYS already uses.
const METRIC_KEYS: Record<PredictionMetric, InsightMetricKey> = {
  [PredictionMetric.CLIENTS_COUNT]: "clientsCount",
  [PredictionMetric.REVENUE]: "revenue",
  [PredictionMetric.OPS_COUNT]: "opsCount",
};

function emptyOfficeInsights(): OfficeInsightsResponse {
  return { clientsCount: null, revenue: null, opsCount: null };
}

// Office view (modules.md module I) — an Office Manager's own office
// (locked) or an Administrator drilled in from the network view. Unlike
// dashboard/forecast, there's no network-level insight to fall back to:
// AIInsight.officeId is required (not nullable), and a per-office narrative
// ("your office's...") doesn't aggregate meaningfully across offices — same
// reasoning already applied to network-level confidence bands (modules.md
// module D). An Administrator must pass ?officeId= explicitly; omitting it
// is a real validation error, not "show the whole network."
export async function getOfficeInsights(req: Request, res: Response): Promise<void> {
  const query = officeInsightsQuerySchema.parse(req.query);
  const officeId = resolveOfficeIdFilter(req, query.officeId);
  if (!officeId) {
    throw new AppError(400, ERROR_CODES.OFFICE_REQUIRED, "officeId is required");
  }

  const office = await officeService.getOfficeById(officeId);
  if (!office) {
    throw new AppError(404, ERROR_CODES.OFFICE_NOT_FOUND, "Office not found");
  }

  const rows = await prisma.aIInsight.findMany({ where: { officeId } });
  const insights = emptyOfficeInsights();
  for (const row of rows) {
    insights[METRIC_KEYS[row.metric]] = { content: toInsightContent(row.content), lastGeneratedAt: row.lastGeneratedAt };
  }

  res.json({ success: true, data: { insights } });
}

// Manual "Regenerate insight" (modules.md module I: "same pattern as F's
// manual BI/ML refresh — for a fresh take without waiting for the next
// cycle"). An Office Manager may only regenerate their own office's
// insight; an Administrator may target any office — same body-scoped
// access check anomaly.controller.ts's detail endpoint already uses.
// Awaits the real generation attempt (insightGeneration.queue.ts) and lets
// a failure propagate to the centralized error handler, unlike the eager
// scheduled scan.
export async function regenerateInsight(req: Request, res: Response): Promise<void> {
  const user = requireUser(req);
  const body = regenerateInsightSchema.parse(req.body);

  if (user.role === "OFFICE_MANAGER" && body.officeId !== user.officeId) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, "You don't have permission to regenerate this office's insight");
  }

  const office = await officeService.getOfficeById(body.officeId);
  if (!office) {
    throw new AppError(404, ERROR_CODES.OFFICE_NOT_FOUND, "Office not found");
  }

  await regenerateInsightNow(body.officeId, body.metric);

  const row = await prisma.aIInsight.findUnique({ where: { officeId_metric: { officeId: body.officeId, metric: body.metric } } });
  res.json({ success: true, data: { insight: row ? { content: toInsightContent(row.content), lastGeneratedAt: row.lastGeneratedAt } : null } });
}
