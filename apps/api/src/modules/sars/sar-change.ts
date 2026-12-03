import type { DbOrTx } from "../../db/client.js";
import { HttpError } from "../../utils/http-error.js";
import { lockCustomer } from "../cases/case-repository.js";
import { findSarCustomer, lockSarRow, type LockedSar } from "./sar-repository.js";

export const sarConflict = (code: string, message: string) => new HttpError(409, code, message);

// Locks the customer, then the SAR. Every SAR write uses this order, so requests cannot deadlock.
export async function lockSar(tx: DbOrTx, sarId: number): Promise<LockedSar> {
  const customerId = await findSarCustomer(tx, sarId);
  if (customerId === undefined) throw HttpError.notFound("SAR not found.");
  await lockCustomer(tx, customerId);
  const sar = await lockSarRow(tx, sarId);
  if (!sar) throw HttpError.notFound("SAR not found.");
  return sar;
}
