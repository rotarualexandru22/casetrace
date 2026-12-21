"use client";

import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api-client";
import { DASHBOARD_KEY } from "@/lib/dashboard-api";

// The app's query client; any saved change can move a dashboard figure, so each one marks the dashboard stale.
function makeQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    mutationCache: new MutationCache({
      onSuccess: () => void client.invalidateQueries({ queryKey: DASHBOARD_KEY }),
    }),
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        // Retry once when the server or network failed; client errors will not change.
        retry: (count, error) =>
          count < 1 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
      },
    },
  });
  return client;
}

// Client-side services shared by every page.
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(makeQueryClient);

  return (
    <QueryClientProvider client={client}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}
