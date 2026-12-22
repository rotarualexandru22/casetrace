"use client";

import { MAX_ALERTS_PER_REQUEST, type AlertDetail, type SessionUser } from "@casetrace/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/ToastProvider";
import { api } from "@/lib/api";
import { caseApi } from "@/lib/case-api";
import { alertReference } from "@/lib/format";
import { sarApi } from "@/lib/sar-api";
import { sarReference } from "@/components/features/sars/labels";
import { caseReference } from "./labels";

type Target = "sar" | "case";

// Sends an owned alert, with any others of the customer the analyst holds, into a SAR or a case.
export function EscalateAlert({ alert, user }: { alert: AlertDetail; user: SessionUser }) {
  const router = useRouter();
  const client = useQueryClient();
  const notify = useToast();
  const existing = alert.customerCase;
  // Alerts join an open case directly only for its owner, while it is still being investigated.
  const joinable = existing?.assigneeId === user.id && existing.acceptsAlerts ? existing : null;
  const [choosing, setChoosing] = useState<Target>();
  const [excluded, setExcluded] = useState<number[]>([]);
  const chooser = useRef<HTMLFieldSetElement>(null);
  const sarTrigger = useRef<HTMLButtonElement>(null);
  const caseTrigger = useRef<HTMLButtonElement>(null);
  const opened = useRef<Target>(undefined);
  const query = new URLSearchParams({
    customerId: String(alert.customer.id),
    status: "in_review",
    assignee: "me",
    pageSize: String(MAX_ALERTS_PER_REQUEST),
  }).toString();
  const held = useQuery({
    queryKey: ["alerts", query],
    queryFn: () => api.alerts(query),
    enabled: choosing !== undefined,
  });
  const others = (held.data?.data ?? []).filter((row) => row.id !== alert.id);

  // Focus follows the chooser when it opens and returns to its button when it is dismissed.
  useEffect(() => {
    if (choosing) {
      opened.current = choosing;
      chooser.current?.focus();
    } else if (opened.current) {
      (opened.current === "case" ? caseTrigger : sarTrigger).current?.focus();
    }
  }, [choosing]);

  const escalate = useMutation({
    mutationFn: async (alertIds: number[]) => {
      if (choosing === "case") {
        // The case may have gone to QA while the chooser was open.
        if (!joinable) throw new Error("This case can no longer take alerts.");
        const detail = await caseApi.addAlerts(joinable.id, alertIds);
        client.setQueryData(["case", detail.id], detail);
        return {
          path: `/cases/${detail.id}`,
          message: `${caseReference(detail.id, detail.originAlertId)} updated.`,
        };
      }
      const sar = await sarApi.create({ customerId: alert.customer.id, alertIds });
      client.setQueryData(["sar", sar.id], sar);
      return { path: `/sars/${sar.id}`, message: `${sarReference(sar.id)} ready to edit.` };
    },
    onSuccess: ({ path, message }) => {
      const stale = [
        ["sars"],
        ["cases"],
        ["alerts"],
        ["alert"],
        ["case-transactions"],
        ["rfi-activity"],
      ];
      for (const queryKey of stale) void client.invalidateQueries({ queryKey });
      notify(message);
      router.push(path);
    },
    // An alert may have changed elsewhere, so both it and the list of held alerts are reread.
    onError: (error) => {
      notify(error.message, "error");
      chooser.current?.focus();
      void client.invalidateQueries({ queryKey: ["alert", alert.id] });
      void client.invalidateQueries({ queryKey: ["alerts"] });
    },
  });

  const caseLabel = joinable
    ? `Add to ${caseReference(joinable.id, joinable.originAlertId)}`
    : "Add to case";
  if (!choosing) {
    return (
      <>
        {joinable && (
          <Button ref={caseTrigger} variant="primary" onClick={() => setChoosing("case")}>
            {caseLabel}
          </Button>
        )}
        <Button
          ref={sarTrigger}
          variant={joinable ? "secondary" : "primary"}
          onClick={() => setChoosing("sar")}
        >
          Write SAR
        </Button>
        {existing && !joinable && (
          <p className="w-full text-ink-secondary">
            This customer has an open case, {caseReference(existing.id, existing.originAlertId)}; a
            new SAR goes to its owner.
          </p>
        )}
      </>
    );
  }

  const label = choosing === "case" ? caseLabel : "Write SAR";
  const chosen = [alert.id, ...others.map((row) => row.id).filter((id) => !excluded.includes(id))];

  return (
    <fieldset ref={chooser} tabIndex={-1} className="flex w-full flex-col gap-2">
      <legend className="font-semibold">{label}</legend>
      {held.isPending && <Spinner label="Looking for your other alerts" />}
      {held.isError && (
        <Notice tone="error" action={<Button onClick={() => void held.refetch()}>Retry</Button>}>
          Your other alerts for this customer could not be loaded.
        </Notice>
      )}
      <label className="flex gap-2">
        <input type="checkbox" checked disabled />
        <span>
          {alertReference(alert.id)} · {alert.rule.name} · score {alert.score}
        </span>
      </label>
      {others.map((row) => (
        <label key={row.id} className="flex gap-2">
          <input
            type="checkbox"
            checked={!excluded.includes(row.id)}
            onChange={() =>
              setExcluded((list) =>
                list.includes(row.id) ? list.filter((id) => id !== row.id) : [...list, row.id],
              )
            }
          />
          <span>
            {alertReference(row.id)} · {row.rule.name} · score {row.score}
          </span>
        </label>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          busy={escalate.isPending}
          disabled={held.isFetching || held.isError}
          onClick={() => escalate.mutate(chosen.slice(0, MAX_ALERTS_PER_REQUEST))}
        >
          Confirm with {chosen.length} alert{chosen.length === 1 ? "" : "s"}
        </Button>
        <Button onClick={() => setChoosing(undefined)} disabled={escalate.isPending}>
          Cancel
        </Button>
      </div>
    </fieldset>
  );
}
