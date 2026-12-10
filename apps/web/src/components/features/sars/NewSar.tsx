"use client";

import { REFERRAL_SOURCES, type CustomerSummary } from "@casetrace/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Notice } from "@/components/ui/Notice";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/ToastProvider";
import { useSession } from "@/hooks/use-session";
import { sarApi } from "@/lib/sar-api";
import { SAR_SOURCE_LABELS } from "./labels";

const SOURCE_OPTIONS = REFERRAL_SOURCES.map((value) => ({
  value,
  label: SAR_SOURCE_LABELS[value],
}));

// Starts a SAR about a customer found by name; admins also say where the referral came from.
export function NewSar() {
  const router = useRouter();
  const notify = useToast();
  const user = useSession().data;
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<(typeof REFERRAL_SOURCES)[number]>("branch_staff");

  const found = useQuery({
    queryKey: ["customers", search],
    queryFn: () => sarApi.customers(new URLSearchParams({ search, pageSize: "10" }).toString()),
    enabled: search !== "",
  });
  const create = useMutation({
    mutationFn: (customer: CustomerSummary) =>
      sarApi.create({ customerId: customer.id, ...(user?.role === "admin" && { source }) }),
    onSuccess: (sar) => router.push(`/sars/${sar.id}`),
    onError: (error) => notify(error.message, "error"),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setSearch(text.trim());
  }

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
      <div className="m-6 mt-4 flex max-w-2xl flex-col gap-3 overflow-auto rounded-md border border-rule-hair bg-paper px-6 py-5">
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
            <form onSubmit={submit} role="search" aria-label="Find a customer">
              <Input
                id="customer-search"
                label="Customer name"
                autoFocus
                maxLength={100}
                value={text}
                onChange={(e) => setText(e.target.value)}
                trailing={<Button type="submit">Search</Button>}
              />
            </form>
            {search !== "" && found.isPending && <Spinner label="Searching" />}
            {found.isError && <Notice tone="error">{found.error.message}</Notice>}
            {found.data?.total === 0 && <p>No customer matches “{search}”.</p>}
            <ul className="flex flex-col">
              {found.data?.data.map((customer) => (
                <li
                  key={customer.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-rule-hair py-2"
                >
                  <span>
                    <span className="font-semibold">{customer.name}</span>
                    <span className="text-ink-secondary">
                      {" "}
                      · {customer.type} · {customer.country} · {customer.declaredActivity}
                    </span>
                  </span>
                  <Button
                    busy={create.isPending && create.variables.id === customer.id}
                    disabled={create.isPending}
                    onClick={() => create.mutate(customer)}
                    aria-label={`Start a SAR about ${customer.name}`}
                  >
                    Start SAR
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
