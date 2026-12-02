import type { RequestHandler } from "express";
import type { AppContext } from "../../types/app-context.js";
import { getStaff } from "./user-service.js";

// Turns service results into responses.
export function createUserController(ctx: AppContext) {
  const list: RequestHandler = async (_req, res) => {
    res.json({ data: await getStaff(ctx) });
  };

  return { list };
}
