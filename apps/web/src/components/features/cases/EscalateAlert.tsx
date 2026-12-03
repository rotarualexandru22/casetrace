"use client";

import { MAX_ALERTS_PER_REQUEST, type AlertDetail, type SessionUser } from "@casetrace/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/ToastProvider";
import { api } from "@/lib/api";
import { caseApi } from "@/lib/case-api";
import { alertReference } from "@/lib/format";
import { caseReference } from "./labels";

// Moves an owned alert into a case, together with any other alerts of the customer the analyst holds.
export function EscalateAlert({ alert, user }: { alert: AlertDetail; user: SessionUser }) {
  const router = useRouter();
  const client = useQueryClient();
  const notify = useToast();
  const existing = alert.customerCase;
  const [choosing, setChoosing] = useState(false);
  const [excluded, setExcluded] = useState<number[]>([]);
  const query = new URLSearchParams({
    customerId: String(alert.customer.id),
    status: "in_review",
    assignee: "me",
    pageSize: String(MAX_ALERTS_PER_REQUEST),
  }).toString();
  const held = useQuery({
    queryKey: ["alerts", query],
    queryFn: () => api.alerts(query),
    enabled: choosing,
  });
  const others = (held.data?.data ?? []).filter((row) => row.id !== alert.id);

  const escalate = useMutation({
    mutationFn: (alertIds: number[]) =>
      existing ? caseApi.addAlerts(existing.id, alertIds) : caseApi.create(alertIds),
    onSuccess: (detail) => {
      client.setQueryData(["case", detail.id], detail);
      for (const queryKey of [["cases"], ["alerts"], ["alert"], ["case-transactions"]]) {
        void client.invalidateQueries({ queryKey });
      }
      notify(`${caseReference(detail.id)} ${existing ? "updated" : "opened"}.`);
      router.push(`/cases/${detail.id}`);
    },
    onError: (error) => {
      notify(error.message, "error");
      void client.invalidateQueries({ queryKey: ["alert", alert.id] });
    },
  });

  if (existing && existing.assigneeId !== user.id) {
    return (
      <p className="w-full text-ink-secondary">
        This customer has an open case, {caseReference(existing.id)}, owned by another analyst.
      </p>
    );
  }

  const label = existing ? `Add to ${caseReference(existing.id)}` : "Open a case";
  if (!choosing) {
    return (
      <Button variant="primary" onClick={() => setChoosing(true)}>
        {label}
      </Button>
    );
  }

  const chosen = [alert.id, ...others.map((row) => row.id).filter((id) => !excluded.includes(id))];

  return (
    <fieldset className="flex w-full flex-col gap-2">
      <legend className="font-semibold">{label}</legend>
      {held.isPending && <Spinner label="Looking for your other alerts" />}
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
          autoFocus
          busy={escalate.isPending}
          disabled={held.isPending}
          onClick={() => escalate.mutate(chosen.slice(0, MAX_ALERTS_PER_REQUEST))}
        >
          Confirm with {chosen.length} alert{chosen.length === 1 ? "" : "s"}
        </Button>
        <Button onClick={() => setChoosing(false)} disabled={escalate.isPending}>
          Cancel
        </Button>
      </div>
    </fieldset>
  );
}
