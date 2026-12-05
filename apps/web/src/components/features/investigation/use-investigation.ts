"use client";

import type { Investigation } from "@casetrace/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/ToastProvider";
import { investigationApi } from "@/lib/investigation-api";

export function useInvestigation(caseId: number) {
  return useQuery({
    queryKey: ["investigation", caseId],
    queryFn: () => investigationApi.view(caseId),
    refetchOnMount: "always",
  });
}

// Saves one investigation change and shows what came back.
export function useInvestigationChange(caseId: number) {
  const client = useQueryClient();
  const notify = useToast();
  const refresh = (key: string) => void client.invalidateQueries({ queryKey: [key, caseId] });

  return useMutation({
    mutationFn: ({ run }: { run: () => Promise<Investigation>; message?: string }) => run(),
    onSuccess: (next, { message }) => {
      client.setQueryData(["investigation", caseId], next);
      refresh("case-audit");
      if (message) notify(message);
    },
    // The case or the investigation may have moved on; show both as they are now.
    onError: (error) => {
      notify(error.message, "error");
      refresh("investigation");
      refresh("case");
    },
  });
}

export type SaveInvestigation = ReturnType<typeof useInvestigationChange>;
