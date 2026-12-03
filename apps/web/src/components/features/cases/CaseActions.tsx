"use client";

import { CASE_PRIORITIES, type CaseDetail, type SessionUser } from "@casetrace/shared";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useKeptFocus } from "@/hooks/use-kept-focus";
import { caseApi } from "@/lib/case-api";
import { PRIORITY_LABELS } from "./labels";
import { TextForm } from "./TextForm";
import type { SaveCase } from "./use-case-change";

// The case-level steps open to the owner now, or why there are none.
export function CaseActions({
  item,
  user,
  save,
}: {
  item: CaseDetail;
  user: SessionUser;
  save: SaveCase;
}) {
  const [form, setForm] = useState<"priority" | "submit">();
  const close = () => setForm(undefined);
  const bar = useKeptFocus<HTMLDivElement>();

  const explain = (text: string) => <p className="text-ink-secondary">{text}</p>;

  function content() {
    if (user.role !== "analyst") return explain("Your role reads cases but does not work them.");
    if (item.assigneeId !== user.id) {
      return explain(`Owned by ${item.assigneeName}. Only the owner can work this case.`);
    }
    if (item.status === "pending_qa") return explain("Submitted to QA; the case is now read-only.");
    if (item.status.startsWith("closed")) return explain("Closed cases are read-only.");

    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          {item.status === "open" && (
            <Button
              variant="primary"
              busy={save.isPending}
              onClick={() =>
                save.mutate({
                  run: () => caseApi.start(item.id),
                  message: "Investigation started.",
                })
              }
            >
              Start investigation
            </Button>
          )}
          {item.status === "in_progress" && (
            <Button variant="primary" onClick={() => setForm("submit")}>
              Submit to QA
            </Button>
          )}
          <Button onClick={() => setForm("priority")}>Change priority</Button>
          {item.status === "pending_rfi" && explain("Decide the open RFI before submitting to QA.")}
        </div>
        {form === "submit" && item.status === "in_progress" && (
          <TextForm
            key="submit"
            label="Investigation summary for QA"
            submitLabel="Send to QA"
            note={<p className="text-xs text-ink-secondary">The case becomes read-only.</p>}
            busy={save.isPending}
            onCancel={close}
            onSubmit={(summary) =>
              save.mutate({
                run: () => caseApi.submit(item.id, summary),
                message: "Case submitted to QA.",
                done: close,
              })
            }
          />
        )}
        {form === "priority" && (
          <TextForm
            key="priority"
            label="Reason for the change"
            submitLabel="Save priority"
            choice={{
              label: "New priority",
              options: CASE_PRIORITIES.filter((value) => value !== item.priority).map((value) => ({
                value,
                label: PRIORITY_LABELS[value],
              })),
            }}
            note={
              <p className="text-xs text-ink-secondary">
                The due date is recalculated from the opening date.
              </p>
            }
            busy={save.isPending}
            onCancel={close}
            onSubmit={(reason, picked) => {
              const priority = CASE_PRIORITIES.find((value) => value === picked);
              if (!priority) return;
              save.mutate({
                run: () => caseApi.changePriority(item.id, { priority, reason }),
                message: "Priority changed.",
                done: close,
              });
            }}
          />
        )}
      </>
    );
  }

  return (
    <div
      ref={bar}
      tabIndex={-1}
      className="flex flex-col gap-2 border-b border-rule-hair bg-band px-4 py-2"
    >
      {content()}
    </div>
  );
}
