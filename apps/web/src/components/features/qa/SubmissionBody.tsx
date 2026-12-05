import type { SubmissionSnapshot } from "@casetrace/shared";
import type { ReactNode } from "react";
import { OUTCOME_LABELS } from "@/components/features/investigation/labels";
import { RedFlagRow } from "@/components/features/investigation/RedFlagRow";
import { ScopeFigures } from "@/components/features/investigation/ScopeFigures";
import { sarReference } from "@/components/features/sars/labels";
import { RFI_OUTCOME_LABELS } from "@/components/features/cases/labels";
import { alertReference, formatPeriod } from "@/lib/format";

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-xs font-semibold text-ink-secondary">{title}</h3>
      {children}
    </div>
  );
}

const text = "max-w-3xl whitespace-pre-wrap";

// An investigation exactly as it was sent to QA.
export function SubmissionBody({ snapshot }: { snapshot: SubmissionSnapshot }) {
  return (
    <div className="flex flex-col gap-4">
      <Part title="Proposed outcome">
        <p className="font-semibold">{OUTCOME_LABELS[snapshot.outcome]}</p>
        <p className={text}>{snapshot.rationale}</p>
      </Part>
      <Part title="Analysis">
        <p className={text}>{snapshot.analysis}</p>
      </Part>
      <Part title="SAR summary">
        <p className={text}>{snapshot.sarSummary}</p>
        <ul>
          {snapshot.sars.map((sar) => (
            <li key={sar.id} className="text-ink-secondary">
              {sarReference(sar.id)}: {sar.summary}
            </li>
          ))}
        </ul>
      </Part>
      <Part title={`Red flags (${snapshot.redFlags.length} decided)`}>
        <ul>
          {snapshot.redFlags.map((flag) => (
            <RedFlagRow key={flag.code} flag={flag} />
          ))}
        </ul>
      </Part>
      <Part title={`Alerts (${snapshot.alerts.length})`}>
        <ul>
          {snapshot.alerts.map((alert) => (
            <li key={alert.id}>
              {alertReference(alert.id)} {alert.ruleName} (score {alert.score}): {alert.summary}
            </li>
          ))}
        </ul>
      </Part>
      <Part title="Requests for information">
        {snapshot.rfis.length ? (
          <ul>
            {snapshot.rfis.map((rfi) => (
              <li key={rfi.id}>
                {rfi.outcome ? RFI_OUTCOME_LABELS[rfi.outcome] : "Undecided"}
                {rfi.comment && `: ${rfi.comment}`}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-secondary">None was sent.</p>
        )}
      </Part>
      <Part title={`Review period ${formatPeriod(snapshot.periodFrom, snapshot.periodTo)}`}>
        <ScopeFigures figures={snapshot.scope} />
      </Part>
    </div>
  );
}
