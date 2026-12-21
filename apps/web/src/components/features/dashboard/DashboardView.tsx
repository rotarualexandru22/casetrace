"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ServerNotice } from "@/components/layout/ServerNotice";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { useSlow } from "@/hooks/use-slow";
import { DASHBOARD_KEY, dashboardApi } from "@/lib/dashboard-api";
import { DashboardBoard } from "./DashboardBoard";

// How often an open dashboard checks for changes made elsewhere.
const REFRESH_MS = 30_000;

// Keeps itself current: polls while the tab is visible, refetches on return, and after any saved change.
const live = {
  refetchInterval: REFRESH_MS,
  refetchOnWindowFocus: true,
  refetchOnMount: "always",
} as const;

// Workload, trends and outcomes from the live records, refreshed without a button.
export function DashboardView() {
  const summary = useQuery({
    queryKey: [...DASHBOARD_KEY, "summary"],
    queryFn: dashboardApi.summary,
    ...live,
  });
  const pulse = useQuery({
    queryKey: [...DASHBOARD_KEY, "pulse"],
    queryFn: dashboardApi.pulse,
    ...live,
  });
  const slow = useSlow(summary.isPending || pulse.isPending);

  // "4 min ago" in the activity feed moves on between refreshes.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const failed = (summary.isError && !summary.data) || (pulse.isError && !pulse.data);
  const error = summary.error ?? pulse.error;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        title="Dashboard"
        context="Workload, trends and outcomes from the live records."
      />
      <div className="min-h-0 flex-1 overflow-auto px-6 pt-4 pb-6">
        {slow && (
          <div className="mb-4">
            <ServerNotice />
          </div>
        )}
        {failed && error ? (
          <Notice
            tone="error"
            action={
              <Button
                onClick={() => {
                  void summary.refetch();
                  void pulse.refetch();
                }}
              >
                Retry
              </Button>
            }
          >
            {error.message}
          </Notice>
        ) : summary.data && pulse.data ? (
          <DashboardBoard dashboard={summary.data} pulse={pulse.data} now={now} />
        ) : (
          <Spinner label="Loading the dashboard" />
        )}
      </div>
    </div>
  );
}
