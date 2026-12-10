"use client";

import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/PageHeader";
import { ServerNotice } from "@/components/layout/ServerNotice";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { useSlow } from "@/hooks/use-slow";
import { dashboardApi } from "@/lib/dashboard-api";
import { formatDateTime } from "@/lib/format";
import { AlertsByRule } from "./AlertsByRule";
import { CaseAgeing } from "./CaseAgeing";
import { DashboardSection } from "./DashboardSection";
import { Dispositions } from "./Dispositions";
import { SlaSchedule } from "./SlaSchedule";

// Workload and outcomes from the live tables, as four numbered schedules.
export function DashboardView() {
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: dashboardApi.summary,
    refetchOnMount: "always",
  });
  const slow = useSlow(dashboard.isFetching);
  const asOf = dashboard.data ? `${formatDateTime(dashboard.data.asOf)} UTC` : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-paper">
      <PageHeader
        title="Dashboard"
        context={asOf ? `Workload and outcomes from the live records, as of ${asOf}.` : undefined}
        actions={
          dashboard.data && (
            <Button onClick={() => void dashboard.refetch()} disabled={dashboard.isFetching}>
              {dashboard.isFetching ? "Refreshing" : "Refresh"}
            </Button>
          )
        }
      />
      <div className="min-h-0 flex-1 overflow-auto pb-6">
        {slow && (
          <div className="px-6 py-4">
            <ServerNotice />
          </div>
        )}
        {dashboard.isPending && (
          <div className="px-6 py-4">
            <Spinner label="Loading the dashboard" />
          </div>
        )}
        {dashboard.isError && !dashboard.data && (
          <div className="px-6 py-4">
            <Notice
              tone="error"
              action={<Button onClick={() => void dashboard.refetch()}>Retry</Button>}
            >
              {dashboard.error.message}
            </Notice>
          </div>
        )}
        {dashboard.data && (
          <>
            <DashboardSection
              number={1}
              title="Alerts per rule"
              caption="Every stored alert, all rule versions, by its status now. False positive share: alerts cleared as false positive among those cleared or escalated."
            >
              <AlertsByRule rows={dashboard.data.alertsByRule} />
            </DashboardSection>
            {/* The two short case schedules sit side by side on wide screens. */}
            <div className="xl:grid xl:grid-cols-2">
              <DashboardSection
                number={2}
                title="Case ageing"
                caption="Cases not yet closed by QA, by whole days since they were opened and by priority."
              >
                <CaseAgeing rows={dashboard.data.caseAgeing} />
              </DashboardSection>
              <DashboardSection
                number={3}
                title="Due dates"
                caption="Open cases past their due date, and closed cases whose approving QA review came after it. Due dates follow priority: 10, 20 or 30 days after opening (demo values)."
              >
                <SlaSchedule rows={dashboard.data.sla} />
              </DashboardSection>
            </div>
            <DashboardSection
              number={4}
              title="Dispositions"
              caption="Decisions recorded so far: alerts cleared, cases closed and cases returned by QA."
            >
              <Dispositions figures={dashboard.data.dispositions} />
            </DashboardSection>
          </>
        )}
      </div>
    </div>
  );
}
