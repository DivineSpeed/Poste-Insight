import type { Request, Response } from "express";
import { requireUser } from "../../lib/requireUser";
import * as userService from "../../services/user/user.service";
import {
  createUserSchema,
  editUserSchema,
  listUsersQuerySchema,
  setActiveSchema,
} from "./user.controller.schemas";

export async function list(req: Request, res: Response): Promise<void> {
  const query = listUsersQuerySchema.parse(req.query);
  const result = await userService.listUsers(query);
  res.json({ success: true, data: result });
}

export async function create(req: Request, res: Response): Promise<void> {
  const body = createUserSchema.parse(req.body);
  const user = await userService.createUser(body);
  res.status(201).json({ success: true, data: { user } });
}

export async function detail(req: Request, res: Response): Promise<void> {
  const result = await userService.getUserDetail(req.params.id);
  res.json({ success: true, data: result });
}

export async function edit(req: Request, res: Response): Promise<void> {
  const body = editUserSchema.parse(req.body);
  const user = await userService.editUser(req.params.id, body, requireUser(req).id);
  res.json({ success: true, data: { user } });
}

export async function setActive(req: Request, res: Response): Promise<void> {
  const body = setActiveSchema.parse(req.body);
  const user = await userService.setActive(req.params.id, body.isActive, requireUser(req).id);
  res.json({ success: true, data: { user } });
}

export async function forceLogout(req: Request, res: Response): Promise<void> {
  const user = await userService.forceLogout(req.params.id, requireUser(req).id);
  res.json({ success: true, data: { user } });
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  const user = await userService.resetPassword(req.params.id);
  res.json({ success: true, data: { user } });
}

export async function remove(req: Request, res: Response): Promise<void> {
  await userService.deleteUser(req.params.id, requireUser(req).id);
  res.json({ success: true, data: null });
}
