import type { SessionUser } from "@casetrace/shared";

declare global {
  namespace Express {
    interface Locals {
      // Set by the authenticate middleware for signed-in requests.
      user?: SessionUser;
    }
  }
}

export {};
