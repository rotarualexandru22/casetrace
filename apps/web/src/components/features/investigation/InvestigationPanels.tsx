"use client";

import type { CaseDetail } from "@casetrace/shared";
import { useCallback, useState } from "react";
import type { SaveCase } from "@/components/features/cases/use-case-change";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import type { CaseStepKey } from "@/lib/case-steps";
import { AnalysisStep } from "./AnalysisStep";
import { DecisionStep } from "./DecisionStep";
import { RedFlagStep } from "./RedFlagStep";
import { ScopeStep } from "./ScopeStep";
import { useInvestigation, useInvestigationChange } from "./use-investigation";

// The owner's four investigation forms, one shown at a time by the case workbench. All stay
// mounted, so text typed in one survives moving to another task.
export function InvestigationPanels({
  item,
  save,
  step,
}: {
  item: CaseDetail;
  save: SaveCase;
  step: CaseStepKey;
}) {
  const query = useInvestigation(item.id);
  const change = useInvestigationChange(item.id);
  const data = query.data;
  const [scopeDirty, setScopeDirty] = useState(false);
  const [analysisDirty, setAnalysisDirty] = useState(false);
  const ignore = useCallback(() => {}, []);
  const shown = ["scope", "red_flags", "analysis", "decision"].includes(step);

  if (query.isPending) return shown ? <Spinner label="Loading investigation" /> : null;
  if (query.isError) {
    return shown ? (
      <Notice tone="error" action={<Button onClick={() => void query.refetch()}>Retry</Button>}>
        {query.error.message}
      </Notice>
    ) : null;
  }
  if (!data) return null;
  return (
    <>
      <div hidden={step !== "scope"}>
        <ScopeStep
          caseId={item.id}
          item={data}
          save={change}
          onDirty={setScopeDirty}
          fromAlert={item.originAlertId !== null}
        />
      </div>
      <div hidden={step !== "red_flags"}>
        <RedFlagStep caseId={item.id} item={data} save={change} />
      </div>
      <div hidden={step !== "analysis"}>
        <AnalysisStep caseId={item.id} item={data} save={change} onDirty={setAnalysisDirty} />
      </div>
      <div hidden={step !== "decision"}>
        <DecisionStep
          caseId={item.id}
          item={data}
          save={change}
          saveCase={save}
          unsaved={scopeDirty || analysisDirty}
          onDirty={ignore}
        />
      </div>
    </>
  );
}
