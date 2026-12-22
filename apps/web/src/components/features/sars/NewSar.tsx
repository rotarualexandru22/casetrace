"use client";

import { REFERRAL_SOURCES, type CustomerSummary } from "@casetrace/shared";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/ui/Notice";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/ToastProvider";
import { useSession } from "@/hooks/use-session";
import { sarApi } from "@/lib/sar-api";
import { CustomerSuggest } from "./CustomerSuggest";
import { SAR_SOURCE_LABELS } from "./labels";

const SOURCE_OPTIONS = REFERRAL_SOURCES.map((value) => ({
  value,
  label: SAR_SOURCE_LABELS[value],
}));

// Starts a SAR about a customer chosen from suggestions; admins also say where the referral came from.
export function NewSar() {
  const router = useRouter();
  const notify = useToast();
  const user = useSession().data;
  const [source, setSource] = useState<(typeof REFERRAL_SOURCES)[number]>("branch_staff");

  const create = useMutation({
    mutationFn: (customer: CustomerSummary) =>
      sarApi.create({ customerId: customer.id, ...(user?.role === "admin" && { source }) }),
    onSuccess: (sar) => router.push(`/sars/${sar.id}`),
    onError: (error) => notify(error.message, "error"),
  });

  if (!user) return null;
  const isAdmin = user.role === "admin";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        title={isAdmin ? "New referral" : "New SAR"}
        context="Find the customer the SAR is about."
        actions={
          <Link href="/sars" className="underline">
            All SARs
          </Link>
        }
      />
      {/* The page column scrolls, so the suggestion list can hang below the panel. */}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="m-6 mt-4 flex max-w-2xl flex-col gap-3 rounded-md border border-rule-hair bg-paper px-6 py-5">
          {user.role === "qa" ? (
            <Notice tone="error">QA reviewers do not write SARs.</Notice>
          ) : (
            <>
              {isAdmin && (
                <Select
                  id="referral-source"
                  label="Referral from"
                  fieldClassName="max-w-60"
                  options={SOURCE_OPTIONS}
                  value={source}
                  onChange={(e) =>
                    setSource(REFERRAL_SOURCES.find((v) => v === e.target.value) ?? "branch_staff")
                  }
                />
              )}
              <CustomerSuggest
                onChoose={(customer) => create.mutate(customer)}
                choosingId={create.isPending ? create.variables.id : undefined}
              />
              {create.isPending && (
                <Spinner label={`Opening the SAR form for ${create.variables.name}`} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
