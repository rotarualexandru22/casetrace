"use client";

import type { Dashboard, DashboardPulse } from "@casetrace/shared";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { monthTitle } from "@/lib/date-input";
import { ActivityFeed } from "./ActivityFeed";
import { AgeingColumns } from "./AgeingColumns";
import { AlertsByRule } from "./AlertsByRule";
import { DashboardPanel } from "./DashboardPanel";
import { DecisionSplits } from "./DecisionSplits";
import { DueDateMeters } from "./DueDateMeters";
import { FlaggedByMonth } from "./FlaggedByMonth";
import { RuleStatusBars } from "./RuleStatusBars";
import { WorkStations } from "./WorkStations";

// The dashboard's panels: the line on top, trend and feed beside each other, then workload and outcomes.
export function DashboardBoard({
  dashboard,
  pulse,
  now,
}: {
  dashboard: Dashboard;
  pulse: DashboardPulse;
  now: number;
}) {
  const [ruleView, setRuleView] = useState<"chart" | "table">("chart");
  const months = pulse.flaggedByMonth;
  const range = months.length
    ? `${monthTitle(`${months[0]!.month}-01`)} to ${monthTitle(`${months[months.length - 1]!.month}-01`)}`
    : "no months yet";

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <DashboardPanel
        title="Where the work stands"
        caption="Records waiting at each station of the line right now. Select a count to open that list."
        className="xl:col-span-3"
      >
        <WorkStations counts={pulse.stations} />
      </DashboardPanel>

      <DashboardPanel
        title="Flagged activity by month"
        caption={`Alerts by the month their suspicious activity ended (${range}), all rules.`}
        className="xl:col-span-2"
      >
        <FlaggedByMonth months={months} />
      </DashboardPanel>

      <DashboardPanel
        title="Recent activity"
        caption="The latest audited actions on alerts, SARs and cases."
        className="xl:row-span-2"
      >
        <ActivityFeed events={pulse.activity} now={now} />
      </DashboardPanel>

      <DashboardPanel
        title="Alerts per rule"
        caption="Every stored alert by rule, split by its review state now."
        className="xl:col-span-2"
        aside={
          // The table holds the same figures, with each count linking to its alerts.
          <div role="group" aria-label="Show alerts per rule as" className="flex gap-1">
            {(["chart", "table"] as const).map((view) => (
              <Button
                key={view}
                size="sm"
                variant={ruleView === view ? "secondary" : "ghost"}
                aria-pressed={ruleView === view}
                onClick={() => setRuleView(view)}
              >
                {view === "chart" ? "Chart" : "Table"}
              </Button>
            ))}
          </div>
        }
      >
        {ruleView === "chart" ? (
          <RuleStatusBars rows={dashboard.alertsByRule} />
        ) : (
          <AlertsByRule rows={dashboard.alertsByRule} />
        )}
      </DashboardPanel>

      <DashboardPanel title="Case ageing" caption="Open cases by whole days since opening.">
        <AgeingColumns rows={dashboard.caseAgeing} />
      </DashboardPanel>

      <DashboardPanel
        title="Due dates"
        caption="Open cases against their due date, by priority (10, 20 or 30 days; demo values)."
      >
        <DueDateMeters rows={dashboard.sla} />
      </DashboardPanel>

      <DashboardPanel title="Decisions" caption="Outcomes recorded so far.">
        <DecisionSplits figures={dashboard.dispositions} />
      </DashboardPanel>
    </div>
  );
}
