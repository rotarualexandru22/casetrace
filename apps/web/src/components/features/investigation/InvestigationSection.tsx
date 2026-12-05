"use client";

import type { CaseDetail, Investigation } from "@casetrace/shared";
import { useCallback, useState } from "react";
import { CaseSection } from "@/components/features/cases/CaseSection";
import type { SaveCase } from "@/components/features/cases/use-case-change";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { AnalysisStep } from "./AnalysisStep";
import { DecisionStep } from "./DecisionStep";
import { RedFlagStep } from "./RedFlagStep";
import { ScopeStep } from "./ScopeStep";
import { useInvestigation, useInvestigationChange } from "./use-investigation";

const STEPS = ["Scope", "Red flags", "Analysis", "Decision"] as const;
type Step = (typeof STEPS)[number];

function isDone(step: Step, item: Investigation) {
  if (step === "Scope") return Boolean(item.sarSummary && item.periodFrom);
  if (step === "Red flags") return item.redFlags.some((flag) => flag.decision);
  if (step === "Analysis") return Boolean(item.analysis);
  return Boolean(item.outcome && item.rationale);
}

// The four steps of the owner's investigation. Hidden steps stay mounted so typed text is kept.
export function InvestigationSection({ item, save }: { item: CaseDetail; save: SaveCase }) {
  const query = useInvestigation(item.id);
  const change = useInvestigationChange(item.id);
  const [step, setStep] = useState<Step>("Scope");
  const data = query.data;
  const [scopeDirty, setScopeDirty] = useState(false);
  const [analysisDirty, setAnalysisDirty] = useState(false);
  const ignore = useCallback(() => {}, []);

  return (
    <CaseSection title="Investigation">
      {query.isPending && <Spinner label="Loading investigation" />}
      {query.isError && (
        <Notice tone="error" action={<Button onClick={() => void query.refetch()}>Retry</Button>}>
          {query.error.message}
        </Notice>
      )}
      {data && (
        <>
          <nav aria-label="Investigation steps" className="flex flex-wrap gap-1">
            {STEPS.map((name, index) => (
              <Button
                key={name}
                size="sm"
                aria-current={step === name ? "step" : undefined}
                variant={step === name ? "primary" : "secondary"}
                onClick={() => setStep(name)}
              >
                {index + 1}. {name}
                {isDone(name, data) && <span> · done</span>}
              </Button>
            ))}
          </nav>
          <div hidden={step !== "Scope"}>
            <ScopeStep caseId={item.id} item={data} save={change} onDirty={setScopeDirty} />
          </div>
          <div hidden={step !== "Red flags"}>
            <RedFlagStep caseId={item.id} item={data} save={change} />
          </div>
          <div hidden={step !== "Analysis"}>
            <AnalysisStep caseId={item.id} item={data} save={change} onDirty={setAnalysisDirty} />
          </div>
          <div hidden={step !== "Decision"}>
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
      )}
    </CaseSection>
  );
}
