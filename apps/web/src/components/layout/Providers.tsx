"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api-client";

// Client-side services shared by every page.
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            // Retry once when the server or network failed; client errors will not change.
            retry: (count, error) =>
              count < 1 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={client}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}
