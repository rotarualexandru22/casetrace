"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { useSession } from "@/hooks/use-session";
import { useSlow } from "@/hooks/use-slow";
import { ApiError, SESSION_ENDED_EVENT } from "@/lib/api-client";
import { ServerNotice } from "./ServerNotice";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

// Frames every signed-in page and sends visitors without a session to the login page.
// The API enforces access; this guard only decides what to show.
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const client = useQueryClient();
  const session = useSession();
  const slow = useSlow(session.isPending);
  const signedOut = session.error instanceof ApiError && session.error.status === 401;

  // Returns to the same page, including the open alert, after signing in again.
  const goToLogin = useCallback(() => {
    const here = `${window.location.pathname}${window.location.search}`;
    if (window.location.pathname === "/login") return;
    router.replace(`/login?next=${encodeURIComponent(here)}`);
  }, [router]);

  useEffect(() => {
    const onEnded = () => {
      goToLogin();
      client.removeQueries();
    };
    window.addEventListener(SESSION_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onEnded);
  }, [client, goToLogin]);

  useEffect(() => {
    if (signedOut) goToLogin();
  }, [signedOut, goToLogin]);

  if (!session.data) {
    return (
      <main className="mx-auto flex max-w-md flex-col gap-3 p-8">
        {session.isError && !signedOut ? (
          <Notice
            tone="error"
            action={<Button onClick={() => void session.refetch()}>Retry</Button>}
          >
            {session.error.message}
          </Notice>
        ) : (
          <>
            <Spinner label="Checking your session" />
            {slow && <ServerNotice />}
          </>
        )}
      </main>
    );
  }

  return (
    <div className="flex h-full">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-paper focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <Sidebar role={session.data.role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar user={session.data} />
        <main id="content" tabIndex={-1} className="flex min-h-0 flex-1 flex-col">
          {children}
        </main>
      </div>
    </div>
  );
}
