"use client";

import type { SarDetail, SessionUser } from "@casetrace/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { caseReference } from "@/components/features/cases/labels";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/ToastProvider";
import { useKeptFocus } from "@/hooks/use-kept-focus";
import { sarApi } from "@/lib/sar-api";
import type { SaveSar } from "./use-sar-change";

// An admin picks the analyst for an unopened SAR.
function AssignControl({ sar, save }: { sar: SarDetail; save: SaveSar }) {
  const staff = useQuery({ queryKey: ["staff"], queryFn: sarApi.staff });
  const [picked, setPicked] = useState("");
  const analysts = (staff.data?.data ?? []).filter(
    (person) => person.role === "analyst" && person.isActive && person.id !== sar.assigneeId,
  );

  if (staff.isError) {
    return (
      <Notice tone="error" action={<Button onClick={() => void staff.refetch()}>Retry</Button>}>
        The analysts could not be loaded.
      </Notice>
    );
  }
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Select
        id="sar-assignee"
        label="Assign to"
        fieldClassName="w-52"
        options={[
          { value: "", label: "Choose an analyst" },
          ...analysts.map((person) => ({ value: String(person.id), label: person.name })),
        ]}
        value={picked}
        onChange={(event) => setPicked(event.target.value)}
      />
      <Button
        variant="primary"
        busy={save.isPending}
        disabled={!picked}
        onClick={() => {
          save.mutate({
            run: () => sarApi.assign(sar.id, Number(picked)),
            message: "SAR assigned.",
          });
          setPicked("");
        }}
      >
        Assign
      </Button>
    </div>
  );
}

// Opens the case, or adds the SAR to the customer's open case.
function OpenCaseButton({ sar }: { sar: SarDetail }) {
  const router = useRouter();
  const client = useQueryClient();
  const notify = useToast();
  const open = useMutation({
    mutationFn: () => sarApi.openCase(sar.id),
    onSuccess: (detail) => {
      client.setQueryData(["case", detail.id], detail);
      const stale = [["sar"], ["sars"], ["cases"], ["alert"], ["alerts"], ["case-sars"]];
      for (const queryKey of stale) void client.invalidateQueries({ queryKey });
      notify(`${caseReference(detail.id)} ${sar.customerCase ? "updated" : "opened"}.`);
      router.push(`/cases/${detail.id}`);
    },
    onError: (error) => {
      notify(error.message, "error");
      void client.invalidateQueries({ queryKey: ["sar", sar.id] });
    },
  });

  return (
    <Button variant="primary" busy={open.isPending} onClick={() => open.mutate()}>
      {sar.customerCase ? `Add to ${caseReference(sar.customerCase.id)}` : "Open case"}
    </Button>
  );
}

// The steps this role may take on a filed SAR now, or where it went.
export function SarActions({
  sar,
  user,
  save,
}: {
  sar: SarDetail;
  user: SessionUser;
  save: SaveSar;
}) {
  const bar = useKeptFocus<HTMLDivElement>();
  const explain = (text: string) => <p className="text-ink-secondary">{text}</p>;

  function content() {
    if (sar.status === "opened" && sar.caseId) {
      return (
        <p className="text-ink-secondary">
          Investigated in{" "}
          <Link href={`/cases/${sar.caseId}`} className="font-semibold text-ink underline">
            {caseReference(sar.caseId)}
          </Link>
          .
        </p>
      );
    }
    if (user.role === "admin") return <AssignControl sar={sar} save={save} />;
    if (user.role === "qa") return explain("QA reviewers read SARs but do not work them.");
    if (sar.status === "queued") {
      return (
        <Button
          variant="primary"
          busy={save.isPending}
          onClick={() => save.mutate({ run: () => sarApi.take(sar.id), message: "SAR taken." })}
        >
          Take SAR
        </Button>
      );
    }
    if (sar.assigneeId !== user.id) {
      return explain(`Assigned to ${sar.assigneeName ?? "another analyst"}.`);
    }
    if (sar.customerCase && !sar.customerCase.acceptsSars) {
      return explain(
        `This customer's case, ${caseReference(sar.customerCase.id)}, is with QA and cannot take more SARs.`,
      );
    }
    return <OpenCaseButton sar={sar} />;
  }

  return (
    <div
      ref={bar}
      tabIndex={-1}
      className="flex flex-wrap items-end gap-2 border-b border-rule-hair bg-desk px-6 py-2.5"
    >
      {content()}
    </div>
  );
}
