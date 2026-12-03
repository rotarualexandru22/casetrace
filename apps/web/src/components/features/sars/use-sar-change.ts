"use client";

import type { SarDetail } from "@casetrace/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/ToastProvider";

export interface SarChange {
  run: () => Promise<SarDetail>;
  message: string;
}

// Saves one SAR change, shows the returned SAR and marks related lists as stale.
export function useSarChange(sarId: number) {
  const client = useQueryClient();
  const notify = useToast();

  return useMutation({
    mutationFn: ({ run }: SarChange) => run(),
    onSuccess: (detail, { message }) => {
      client.setQueryData(["sar", detail.id], detail);
      for (const queryKey of [["sars"], ["alerts"], ["alert"]]) {
        void client.invalidateQueries({ queryKey });
      }
      notify(message);
    },
    // Someone else may have moved the SAR first; show its current state.
    onError: (error) => {
      notify(error.message, "error");
      void client.invalidateQueries({ queryKey: ["sar", sarId] });
    },
  });
}

export type SaveSar = ReturnType<typeof useSarChange>;
