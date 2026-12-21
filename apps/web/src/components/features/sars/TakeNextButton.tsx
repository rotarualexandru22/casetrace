"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { WaitDialog } from "@/components/ui/WaitDialog";
import { settleSlowly } from "@/lib/fetch-delay";
import { sarApi } from "@/lib/sar-api";
import { sarReference } from "./labels";

// Takes the next SAR in queue order and opens it, behind a wait that cannot be dismissed.
export function TakeNextButton() {
  const router = useRouter();
  const client = useQueryClient();
  const notify = useToast();
  const take = useMutation({
    mutationFn: () => settleSlowly(sarApi.takeNext()),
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
  // The wait stays up until the SAR page replaces this one, so it never flashes away first.
  const waiting = take.isPending || take.isSuccess;

  return (
    <>
      <Button
        variant="primary"
        disabled={waiting}
        onClick={() => take.mutate()}
        className="text-sm"
      >
        <span className="translate-y-px">Take next SAR</span>
      </Button>
      {waiting && (
        <WaitDialog
          title="Fetching the next SAR"
          message="Taking the next SAR in queue order and assigning it to you. This takes a few seconds."
        />
      )}
    </>
  );
}
