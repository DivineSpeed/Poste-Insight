import { Router } from "express";
import bureaus from "../data/bureaus.json";

export const bureausRouter = Router();

bureausRouter.get("/", (_req, res) => {
  res.json(bureaus);
});
