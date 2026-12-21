"use client";

import type { AlertSummary, SessionUser } from "@casetrace/shared";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { CloseIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import { alertReference } from "@/lib/format";
import { WorkflowLine } from "@/components/features/workflow/WorkflowLine";
import { alertStations } from "@/components/features/workflow/stations";
import { AlertStatusMark } from "./AlertStatusMark";
import { EvidenceSections } from "./EvidenceSections";
import { FindingSection } from "./FindingSection";
import { SubjectSection } from "./SubjectSection";
import { TriageFooter } from "./TriageFooter";
import type { Triage } from "./use-triage";

export const DRAWER_TITLE_ID = "alert-drawer-title";

// The evidence for one alert. The queue row, when known, fills the heading while it loads.
export function AlertDrawer({
  alertId,
  row,
  user,
  triage,
  closing,
  onClosingChange,
  onClosed,
  onDismiss,
}: {
  alertId: number;
  row: AlertSummary | undefined;
  user: SessionUser;
  triage: Triage;
  closing: boolean;
  onClosingChange: (closing: boolean) => void;
  onClosed: (id: number) => void;
  onDismiss: () => void;
}) {
  const query = useQuery({ queryKey: ["alert", alertId], queryFn: () => api.alert(alertId) });
  const detail = query.data;
  const alert = detail ?? row;
  const missing = query.error instanceof ApiError && query.error.status === 404;

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper">
      <div className="shrink-0 border-b border-rule-hair px-5 pt-3 pb-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-medium">{alertReference(alertId)}</span>
              {alert && <AlertStatusMark status={alert.status} showLabel />}
            </p>
            <h2
              id={DRAWER_TITLE_ID}
              className="text-xl font-extrabold tracking-[-0.01em] text-balance"
            >
              {alert?.rule.name ?? "Alert"}
            </h2>
            {alert && (
              <p className="text-ink-secondary">
                {alert.customer.name} · score {alert.score}
              </p>
            )}
          </div>
          <Button
            size="icon"
            onClick={onDismiss}
            aria-label="Close evidence"
            className="shrink-0 rounded-xl"
          >
            <CloseIcon />
          </Button>
        </div>
        {alert && (
          <WorkflowLine
            label="Where this alert stands"
            stations={alertStations(
              alert.status,
              detail?.sarId,
              detail?.caseId,
              detail?.caseOriginAlertId,
            )}
            className="mt-4"
          />
        )}
      </div>

      <div
        className="min-h-0 flex-1 overflow-auto pb-6"
        tabIndex={0}
        role="region"
        aria-label="Alert evidence"
      >
        {query.isError && (
          <div className="px-5 pt-4">
            <Notice
              tone="error"
              action={
                missing ? (
                  <Button onClick={onDismiss}>Back to the queue</Button>
                ) : (
                  <Button onClick={() => void query.refetch()}>Retry</Button>
                )
              }
            >
              {missing ? "This alert does not exist." : query.error.message}
            </Notice>
          </div>
        )}
        {alert && !missing && <FindingSection alert={alert} detail={detail} userId={user.id} />}
        {query.isPending && (
          <div className="px-5 pt-6">
            <Spinner label="Loading evidence" />
          </div>
        )}
        {detail && (
          <>
            <EvidenceSections alert={detail} />
            <SubjectSection customerId={detail.customer.id} />
          </>
        )}
      </div>

      {alert && !missing && (
        <TriageFooter
          alert={alert}
          detail={detail}
          user={user}
          triage={triage}
          closing={closing}
          onClosingChange={onClosingChange}
          onClosed={onClosed}
        />
      )}
    </div>
  );
}
