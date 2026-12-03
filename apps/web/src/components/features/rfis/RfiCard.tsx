import type { Rfi } from "@casetrace/shared";
import { RfiBadge } from "@/components/features/cases/CaseBadges";
import { RFI_OUTCOME_LABELS } from "@/components/features/cases/labels";
import type { SaveCase } from "@/components/features/cases/use-case-change";
import { Badge } from "@/components/ui/Badge";
import { formatDateTime } from "@/lib/format";
import { DemoControls } from "./DemoControls";
import { RfiActions } from "./RfiActions";
import { RfiActivityReview } from "./RfiActivityReview";
import { RfiTimetable } from "./RfiTimetable";

// One request for information: questions, timetable, reply, decision and, while open, its actions.
export function RfiCard({
  caseId,
  rfi,
  number,
  canWork,
  save,
}: {
  caseId: number;
  rfi: Rfi;
  number: number;
  canWork: boolean;
  save: SaveCase;
}) {
  const open = rfi.stage !== "closed";

  return (
    <article className="flex flex-col gap-3 border-b border-rule-hair pb-4">
      <h3 className="flex flex-wrap items-center gap-2 font-semibold">
        RFI {number}
        {rfi.outcome ? (
          <Badge tone={rfi.outcome === "satisfactory" ? "blue" : "red"}>
            {RFI_OUTCOME_LABELS[rfi.outcome]}
          </Badge>
        ) : (
          <RfiBadge stage={rfi.stage} />
        )}
      </h3>
      <p className="max-w-[75ch] break-words whitespace-pre-wrap">{rfi.questions}</p>
      <RfiTimetable rfi={rfi} />
      {rfi.response && (
        <div>
          <h4 className="text-xs font-semibold">
            {rfi.responseSimulated ? "Simulated customer reply" : "Customer reply"}
            {rfi.respondedAt && ` · ${formatDateTime(rfi.respondedAt)} UTC`}
          </h4>
          <p className="max-w-[75ch] break-words whitespace-pre-wrap">{rfi.response}</p>
        </div>
      )}
      {rfi.decisionComment && (
        <div>
          <h4 className="text-xs font-semibold">Assessment</h4>
          <p className="max-w-[75ch] break-words whitespace-pre-wrap">{rfi.decisionComment}</p>
        </div>
      )}
      {open && canWork && (
        <>
          <RfiActions caseId={caseId} rfi={rfi} save={save} />
          <DemoControls caseId={caseId} rfi={rfi} save={save} />
        </>
      )}
      {open && <RfiActivityReview caseId={caseId} rfiId={rfi.id} />}
    </article>
  );
}
