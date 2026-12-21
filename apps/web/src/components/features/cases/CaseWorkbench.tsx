"use client";

import type { CaseDetail, SessionUser } from "@casetrace/shared";
import { useState, type ReactNode } from "react";
import { InvestigationPanels } from "@/components/features/investigation/InvestigationPanels";
import { useInvestigation } from "@/components/features/investigation/use-investigation";
import { LinkedCustomers } from "@/components/features/links/LinkedCustomers";
import { CaseSubmissions } from "@/components/features/qa/CaseSubmissions";
import { RfiSection } from "@/components/features/rfis/RfiSection";
import { Button } from "@/components/ui/Button";
import { ReviewIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/Spinner";
import { useKeptFocus } from "@/hooks/use-kept-focus";
import { caseApi } from "@/lib/case-api";
import { caseSteps, type CaseStep, type CaseStepKey } from "@/lib/case-steps";
import { linkApi } from "@/lib/link-api";
import { CaseAlerts } from "./CaseAlerts";
import { CaseAudit } from "./CaseAudit";
import { CaseNotes } from "./CaseNotes";
import { CaseProfile } from "./CaseProfile";
import { CaseSars } from "./CaseSars";
import { CaseTimeline } from "./CaseTimeline";
import type { SaveCase } from "./use-case-change";

const INVESTIGATION: readonly CaseStepKey[] = ["scope", "red_flags", "analysis", "decision"];

// The step's marker: a cobalt tick when done, a ring on the current one, dashed when optional.
function TaskDot({ step }: { step: CaseStep }) {
  if (step.state === "done") {
    return (
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
        <ReviewIcon />
      </span>
    );
  }
  const ring =
    step.state === "current"
      ? "border-[3px] border-accent bg-paper"
      : step.state === "optional"
        ? "border-2 border-dashed border-rule-control bg-band"
        : "border-2 border-rule-control bg-paper";
  return <span aria-hidden="true" className={`size-6 shrink-0 rounded-full ${ring}`} />;
}

const STATE_WORDS = { done: "done", current: "next step", upcoming: "to do", optional: "optional" };

// What the analyst consults while working, one tab at a time.
function Evidence({ item, user, canWork, save }: CaseTabsProps) {
  const tabs = ["Alerts", "SARs", "Transactions", "Notes", "History", "Customer"] as const;
  const [tab, setTab] = useState<(typeof tabs)[number]>("Alerts");
  const panels: Record<(typeof tabs)[number], ReactNode> = {
    Alerts: <CaseAlerts alerts={item.alerts} user={user} />,
    SARs: <CaseSars caseId={item.id} />,
    Transactions: <CaseTimeline caseId={item.id} />,
    Notes: <CaseNotes item={item} canWrite={canWork} save={save} />,
    History: <CaseAudit caseId={item.id} />,
    Customer: (
      <>
        <CaseProfile profile={item.profile} />
        <LinkedCustomers queryKey={["case-links", item.id]} load={() => linkApi.forCase(item.id)} />
      </>
    ),
  };
  return (
    <section
      aria-label="Evidence"
      className="min-w-0 rounded-md border border-rule-hair bg-paper pb-6 xl:col-span-2 2xl:col-span-1"
    >
      <div
        role="tablist"
        aria-label="Evidence"
        className="flex flex-wrap gap-1 border-b border-rule-hair px-4 pt-4 pb-2"
      >
        {tabs.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`evidence-${name}`}
            aria-selected={tab === name}
            aria-controls="evidence-panel"
            onClick={() => setTab(name)}
            className={`h-7 cursor-pointer rounded-full px-3 text-xs font-semibold transition-colors duration-150 ${
              tab === name
                ? "bg-selected text-ink"
                : "text-ink-secondary hover:bg-band hover:text-ink"
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      {/* Every panel stays mounted, so a note being typed survives a look at another tab. */}
      {tabs.map((name) => (
        <div
          key={name}
          id={name === tab ? "evidence-panel" : undefined}
          role="tabpanel"
          aria-labelledby={`evidence-${name}`}
          hidden={name !== tab}
        >
          {panels[name]}
        </div>
      ))}
    </section>
  );
}

interface CaseTabsProps {
  item: CaseDetail;
  user: SessionUser;
  canWork: boolean;
  save: SaveCase;
}

// The case as three panes: its tasks in order, the task at hand, and the evidence beside it.
export function CaseWorkbench(props: CaseTabsProps) {
  const { item, canWork } = props;
  const investigation = useInvestigation(item.id);
  const working = canWork && item.status !== "open";
  // The owner's path depends on the saved investigation, so it waits for it instead of jumping.
  if (working && investigation.isPending) return <Spinner label="Loading the case tasks" />;
  const steps = caseSteps(item, investigation.data);
  const current = steps.find((step) => step.state === "current")?.key ?? "qa";
  return <Panes {...props} steps={steps} first={canWork ? current : "qa"} working={working} />;
}

// The panes open on the next step once, then stay on the task the analyst is on: finishing a
// step never moves them on by itself, so the optional RFI task is never skipped over.
function Panes({
  item,
  user,
  canWork,
  save,
  steps,
  first,
  working,
}: CaseTabsProps & { steps: CaseStep[]; first: CaseStepKey; working: boolean }) {
  const [activeKey, setPicked] = useState<CaseStepKey>(first);
  // A button that disappears (Start, a saved form) leaves focus in the task pane, not the page top.
  const pane = useKeptFocus<HTMLElement>();
  const active = steps.find((step) => step.key === activeKey)!;
  const index = steps.indexOf(active);
  const next = steps[index + 1];
  const doneCount = steps.filter((step) => step.state === "done").length;

  let body: ReactNode = null;
  if (active.key === "start") {
    body =
      item.status === "open" && canWork ? (
        <div>
          <Button
            variant="primary"
            busy={save.isPending}
            className="text-sm"
            onClick={() =>
              save.mutate(
                { run: () => caseApi.start(item.id), message: "Investigation started." },
                { onSuccess: () => setPicked("scope") },
              )
            }
          >
            Start investigation
          </Button>
        </div>
      ) : (
        <p className="text-ink-secondary">{active.summary ?? "Waiting for the owner to start."}</p>
      );
  } else if (INVESTIGATION.includes(active.key) && !working) {
    body = (
      <p className="text-ink-secondary">
        {canWork
          ? "Start the investigation first."
          : "Only the case owner works these steps; QA reads them in the submission."}
      </p>
    );
  } else if (active.key === "rfi") {
    body = <RfiSection item={item} canWork={canWork} save={save} />;
  } else if (active.key === "qa") {
    body = <CaseSubmissions item={item} user={user} save={save} />;
  }

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[15rem_minmax(0,1fr)] 2xl:grid-cols-[15rem_minmax(0,1fr)_28rem]">
      <nav
        aria-label="Case tasks"
        className="flex flex-col gap-1 rounded-md border border-rule-hair bg-paper p-3 xl:sticky xl:top-0"
      >
        <p className="px-2 text-xs text-ink-secondary">
          {doneCount} of {steps.length} done
        </p>
        <span className="mx-2 mt-1 mb-2 block h-1.5 overflow-hidden rounded-full bg-band">
          <span
            className="block h-full rounded-full bg-accent transition-[width] duration-200"
            style={{ width: `${(doneCount / steps.length) * 100}%` }}
          />
        </span>
        <ol className="flex flex-col gap-0.5">
          {steps.map((step) => (
            <li key={step.key}>
              <button
                type="button"
                aria-current={step.key === active.key ? "step" : undefined}
                onClick={() => setPicked(step.key)}
                className={`flex w-full cursor-pointer items-center gap-2.5 rounded-sm px-2 py-1.5 text-left transition-colors duration-150 ${
                  step.key === active.key ? "bg-selected font-bold" : "hover:bg-band"
                }`}
              >
                <TaskDot step={step} />
                <span className="min-w-0 truncate">{step.name}</span>
                <span className="sr-only">, {STATE_WORDS[step.state]}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section
        ref={pane}
        tabIndex={-1}
        aria-labelledby="task-title"
        className="flex min-w-0 flex-col gap-4 rounded-md border border-rule-hair bg-paper px-6 py-5"
      >
        <div className="flex flex-col gap-1">
          <h2 id="task-title" className="text-xl font-extrabold tracking-[-0.01em]">
            {active.name}
            {active.state === "optional" && (
              <span className="ml-2 text-sm font-normal text-ink-secondary">(optional)</span>
            )}
          </h2>
          <p className="text-ink-secondary">{active.ask}</p>
        </div>
        {body}
        {working && <InvestigationPanels item={item} save={save} step={active.key} />}
        {/* Moving on only changes the task shown; each form saves with its own button. */}
        <div className="flex items-center justify-between gap-2 border-t border-rule-hair pt-4">
          {index > 0 ? (
            <Button onClick={() => setPicked(steps[index - 1]!.key)}>Back</Button>
          ) : (
            <span />
          )}
          {next && (
            <Button variant="ghost" className="text-sm" onClick={() => setPicked(next.key)}>
              Next task: {next.name}
            </Button>
          )}
        </div>
      </section>

      <Evidence item={item} user={user} canWork={canWork} save={save} />
    </div>
  );
}
