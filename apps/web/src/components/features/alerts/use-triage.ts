"use client";

import type { AlertDetail, AlertSummary, CloseAlertRequest, Paginated } from "@casetrace/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/ToastProvider";
import { caseReference } from "@/components/features/cases/labels";
import { api } from "@/lib/api";
import { settleSlowly } from "@/lib/fetch-delay";
import { alertReference } from "@/lib/format";

// The triage actions and how the cached queue and evidence follow them.
export function useTriage() {
  const client = useQueryClient();
  const notify = useToast();

  // Updates the row in place, so a changed alert does not vanish from under the analyst.
  function show(detail: AlertDetail) {
    client.setQueryData(["alert", detail.id], detail);
    client.setQueriesData<Paginated<AlertSummary>>({ queryKey: ["alerts"] }, (page) =>
      page
        ? {
            ...page,
            data: page.data.map((row) =>
              row.id === detail.id
                ? {
                    ...row,
                    status: detail.status,
                    assigneeId: detail.assigneeId,
                    assigneeName: detail.assigneeName,
                  }
                : row,
            ),
          }
        : page,
    );
  }

  // Someone else may have changed the alert first; show their version.
  function onError(error: Error, id: number) {
    notify(error.message, "error");
    void client.invalidateQueries({ queryKey: ["alert", id] });
    void client.invalidateQueries({ queryKey: ["alerts"] });
  }

  const markStale = () =>
    void client.invalidateQueries({ queryKey: ["alerts"], refetchType: "none" });

  // Says which case the alert went into, with a link to it.
  function announceCase(detail: AlertDetail) {
    show(detail);
    markStale();
    void client.invalidateQueries({ queryKey: ["cases"] });
    if (!detail.caseId) return;
    const name = caseReference(detail.caseId, detail.caseOriginAlertId);
    const joined = detail.caseOriginAlertId !== detail.id;
    notify(
      joined ? `${alertReference(detail.id)} added to ${name}.` : `${name} opened as a case.`,
      "success",
      { href: `/cases/${detail.caseId}`, label: `Open ${name}` },
    );
  }

  // Assigning opens the alert as a case; the wait stands in for a slower case system.
  const assign = useMutation({
    mutationFn: (id: number) => settleSlowly(api.assignAlert(id)),
    onSuccess: announceCase,
    onError,
  });

  // An alert already in review is opened as a case the same way.
  const openCase = useMutation({
    mutationFn: (id: number) => settleSlowly(api.openAlertCase(id)),
    onSuccess: announceCase,
    onError,
  });

  const release = useMutation({
    mutationFn: api.releaseAlert,
    onSuccess: (detail) => {
      show(detail);
      markStale();
      notify(`${alertReference(detail.id)} returned to the queue.`);
    },
    onError,
  });

  const close = useMutation({
    mutationFn: ({ id, request }: { id: number; request: CloseAlertRequest }) =>
      api.closeAlert(id, request),
    onSuccess: (detail) => {
      show(detail);
      void client.invalidateQueries({ queryKey: ["alerts"] });
      notify(`${alertReference(detail.id)} cleared as a false positive.`);
    },
    onError: (error, { id }) => onError(error, id),
  });

  return { assign, openCase, release, close };
}

export type Triage = ReturnType<typeof useTriage>;
