import type { Anomaly } from "@prisma/client";
import type { Request, Response } from "express";
import { subscribe } from "../../lib/eventBus";
import { ERROR_CODES } from "../../lib/errorCodes";
import { AppError } from "../../lib/errors";
import { requireUser } from "../../lib/requireUser";
import { openSseConnection } from "../../lib/sse";
import * as anomalyService from "../../services/anomaly/anomaly.service";
import { listAnomaliesQuerySchema } from "./anomaly.controller.schemas";

// An Office Manager's own officeId always wins over any officeId query
// param they might pass — never trust client-supplied scoping for a role
// that's meant to be locked to one office.
function resolveOfficeIdFilter(req: Request, requestedOfficeId?: string): string | undefined {
  const user = requireUser(req);
  return user.role === "OFFICE_MANAGER" ? (user.officeId ?? undefined) : requestedOfficeId;
}

// Prisma's Decimal (anomalyScore) serializes to a string via decimal.js's
// own toJSON(), not a number — every response leaving this controller
// (list, detail, and the live stream) converts it explicitly rather than
// leaking that wire-format surprise to the frontend.
function toAnomalyResponse(anomaly: Anomaly) {
  return { ...anomaly, anomalyScore: anomaly.anomalyScore.toNumber() };
}

export async function list(req: Request, res: Response): Promise<void> {
  const query = listAnomaliesQuerySchema.parse(req.query);
  const officeId = resolveOfficeIdFilter(req, query.officeId);
  const { anomalies, total, page, pageSize } = await anomalyService.listAnomalies({ ...query, officeId });
  res.json({ success: true, data: { anomalies: anomalies.map(toAnomalyResponse), total, page, pageSize } });
}

export async function detail(req: Request, res: Response): Promise<void> {
  const user = requireUser(req);
  const anomaly = await anomalyService.getAnomalyById(req.params.id);
  if (!anomaly) {
    throw new AppError(404, ERROR_CODES.ANOMALY_NOT_FOUND, "Anomaly not found");
  }
  if (user.role === "OFFICE_MANAGER" && anomaly.officeId !== user.officeId) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, "You don't have permission to view this anomaly");
  }
  res.json({ success: true, data: { anomaly: toAnomalyResponse(anomaly) } });
}

// Module E: the live-updating anomaly list — subscribes this one
// connection to the anomaly.flagged event-bus topic (module F) and streams
// each event over SSE, scoped the same way list/detail are (an Office
// Manager only ever receives their own office's anomalies).
export function stream(req: Request, res: Response): void {
  const user = requireUser(req);
  const officeId = user.role === "OFFICE_MANAGER" ? user.officeId : null;

  const connection = openSseConnection(res);
  const unsubscribe = subscribe("anomaly.flagged", (anomaly) => {
    if (officeId && anomaly.officeId !== officeId) {
      return;
    }
    connection.send("anomaly.flagged", toAnomalyResponse(anomaly));
  });

  req.on("close", () => {
    unsubscribe();
    connection.close();
  });
}
