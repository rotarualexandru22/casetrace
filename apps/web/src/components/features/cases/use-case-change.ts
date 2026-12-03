"use client";

import type { CaseDetail } from "@casetrace/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/ToastProvider";

export interface CaseChange {
  run: () => Promise<CaseDetail>;
  message: string;
  // Called only when the change was saved, e.g. to close the form that sent it.
  done?: () => void;
}

// Saves one case change, shows the returned case and marks related lists as stale.
export function useCaseChange(caseId: number) {
  const client = useQueryClient();
  const notify = useToast();

  return useMutation({
    mutationFn: ({ run }: CaseChange) => run(),
    onSuccess: (detail, { message, done }) => {
      client.setQueryData(["case", detail.id], detail);
      for (const queryKey of [["cases"], ["alerts"], ["alert"], ["rfi-activity", detail.id]]) {
        void client.invalidateQueries({ queryKey });
      }
      notify(message);
      done?.();
    },
    // Someone or something else may have changed the case first; show its current state.
    onError: (error) => {
      notify(error.message, "error");
      void client.invalidateQueries({ queryKey: ["case", caseId] });
    },
  });
}

export type SaveCase = ReturnType<typeof useCaseChange>;
