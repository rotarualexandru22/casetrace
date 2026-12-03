"use client";

import type { AlertSummary, SessionUser } from "@casetrace/shared";
import { useState } from "react";
import { AlertDrawer, DRAWER_TITLE_ID } from "@/components/features/alerts/AlertDrawer";
import { useTriage } from "@/components/features/alerts/use-triage";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { alertReference, formatPeriod } from "@/lib/format";
import { CaseSection } from "./CaseSection";

// The alerts under investigation; each opens the same evidence paper as the queue.
export function CaseAlerts({ alerts, user }: { alerts: AlertSummary[]; user: SessionUser }) {
  const [openId, setOpenId] = useState<number>();
  const triage = useTriage();
  const close = () => setOpenId(undefined);

  return (
    <CaseSection title={`Alerts (${alerts.length})`}>
      <ul className="flex flex-col">
        {alerts.map((alert) => (
          <li
            key={alert.id}
            className="flex flex-wrap items-start justify-between gap-2 border-b border-rule-hair py-2"
          >
            <div className="min-w-0 flex-1 basis-64">
              <p>
                <span className="font-mono text-xs font-medium">{alertReference(alert.id)}</span>{" "}
                <span className="font-semibold">{alert.rule.name}</span>
                <span className="text-ink-secondary">
                  {" "}
                  · score {alert.score} · {formatPeriod(alert.periodStart, alert.periodEnd)}
                </span>
              </p>
              <p className="text-ink-secondary">{alert.summary}</p>
            </div>
            <Button
              onClick={() => setOpenId(alert.id)}
              aria-label={`View evidence for ${alertReference(alert.id)}`}
            >
              View evidence
            </Button>
          </li>
        ))}
      </ul>
      {openId !== undefined && (
        <Modal
          labelledBy={DRAWER_TITLE_ID}
          onClose={close}
          className="m-0 ml-auto h-dvh max-h-dvh w-[35rem] max-w-full"
        >
          <AlertDrawer
            alertId={openId}
            row={alerts.find((alert) => alert.id === openId)}
            user={user}
            triage={triage}
            closing={false}
            onClosingChange={() => {}}
            onClosed={close}
            onDismiss={close}
          />
        </Modal>
      )}
    </CaseSection>
  );
}
