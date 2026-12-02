import type { SessionUser } from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import { listUsers } from "./user-repository.js";

export interface StaffUser extends SessionUser {
  isActive: boolean;
  lastLoginAt: string | null;
}

// Staff accounts for the admin view; password hashes are never selected.
export async function getStaff(ctx: AppContext): Promise<StaffUser[]> {
  const rows = await listUsers(ctx.db);
  return rows.map((u) => ({ ...u, lastLoginAt: u.lastLoginAt?.toISOString() ?? null }));
}
