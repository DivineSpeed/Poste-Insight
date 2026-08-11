import type { Request, Response } from "express";
import * as dataRefreshService from "../../services/dataRefresh/dataRefresh.service";

export function getStatus(_req: Request, res: Response): void {
  res.json({ success: true, data: dataRefreshService.getRefreshStatus() });
}

export async function trigger(_req: Request, res: Response): Promise<void> {
  const status = await dataRefreshService.triggerRefresh();
  res.json({ success: true, data: status });
}
