import type { Request, Response } from "express";
import * as officeService from "../../services/office/office.service";

export async function list(_req: Request, res: Response): Promise<void> {
  const offices = await officeService.listOffices();
  res.json({ success: true, data: { offices } });
}
