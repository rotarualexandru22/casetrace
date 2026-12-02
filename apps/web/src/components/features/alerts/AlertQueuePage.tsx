"use client";

import { useSession } from "@/hooks/use-session";
import { AlertQueue } from "./AlertQueue";

// The shell renders its children only once the session is known.
export function AlertQueuePage() {
  const session = useSession();
  return session.data ? <AlertQueue user={session.data} /> : null;
}
