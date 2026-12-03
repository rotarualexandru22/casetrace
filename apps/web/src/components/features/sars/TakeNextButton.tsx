"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { sarApi } from "@/lib/sar-api";
import { sarReference } from "./labels";

// Takes the next SAR in queue order and opens it.
export function TakeNextButton() {
  const router = useRouter();
  const client = useQueryClient();
  const notify = useToast();
  const take = useMutation({
    mutationFn: sarApi.takeNext,
    onSuccess: (sar) => {
      client.setQueryData(["sar", sar.id], sar);
      void client.invalidateQueries({ queryKey: ["sars"] });
      notify(`${sarReference(sar.id)} is yours.`);
      router.push(`/sars/${sar.id}`);
    },
    onError: (error) => {
      notify(error.message, "error");
      void client.invalidateQueries({ queryKey: ["sars"] });
    },
  });

  return (
    <Button variant="primary" busy={take.isPending} onClick={() => take.mutate()}>
      Take next SAR
    </Button>
  );
}
