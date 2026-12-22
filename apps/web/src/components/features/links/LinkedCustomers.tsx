"use client";

import type { CustomerLinks } from "@casetrace/shared";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { capitalize, countryName } from "@/components/features/alerts/labels";
import { CaseSection } from "@/components/features/cases/CaseSection";
import { CASE_STATUS_LABELS, caseReference } from "@/components/features/cases/labels";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { customerReference, REASON_TITLES, reasonText } from "./labels";

// Customers linked to the subject, each with every reason for the link written out.
export function LinkedCustomers({
  queryKey,
  load,
}: {
  queryKey: readonly unknown[];
  load: () => Promise<CustomerLinks>;
}) {
  const query = useQuery({ queryKey, queryFn: load });
  const linked = query.data?.data ?? [];

  return (
    <CaseSection title={query.data ? `Linked customers (${linked.length})` : "Linked customers"}>
      {query.isPending && <Spinner label="Looking for linked customers" />}
      {query.isError && (
        <Notice tone="error" action={<Button onClick={() => void query.refetch()}>Retry</Button>}>
          Linked customers could not be loaded.
        </Notice>
      )}
      {query.data && linked.length === 0 && (
        <p className="text-ink-secondary">
          No other customer shares an address, a director or owner, or an uncommon counterparty with
          the subject.
        </p>
      )}
      {linked.length > 0 && (
        <ul className="flex flex-col">
          {linked.map((customer) => (
            <li
              key={customer.id}
              className="flex flex-col gap-2 border-b border-rule-hair py-3 last:border-b-0"
            >
              <div className="flex flex-col gap-0.5">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-bold">{customer.name}</span>
                  <span className="font-mono text-xs text-ink-secondary">
                    {customerReference(customer.id)}
                  </span>
                </p>
                <p className="text-xs text-ink-secondary">
                  {capitalize(customer.type)} · {countryName(customer.country)} ·{" "}
                  {capitalize(customer.riskRating)} risk · {customer.openAlerts} open{" "}
                  {customer.openAlerts === 1 ? "alert" : "alerts"}
                </p>
              </div>
              {customer.case && (
                <p>
                  <Link href={`/cases/${customer.case.id}`} className="underline">
                    {caseReference(customer.case.id, customer.case.originAlertId)}
                  </Link>{" "}
                  <span className="text-ink-secondary">
                    {CASE_STATUS_LABELS[customer.case.status]}
                  </span>
                </p>
              )}
              {/* Each reason hangs off a short accent line, like a branch from the subject. */}
              <dl className="flex flex-col gap-2">
                {customer.reasons.map((reason, index) => (
                  <div key={index} className="border-l-2 border-accent/50 pl-2.5">
                    <dt className="text-xs font-bold">{REASON_TITLES[reason.kind]}</dt>
                    <dd>{reasonText(reason)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
      {query.data && (
        <p className="rounded-md border border-ochre/30 bg-ochre-wash/60 px-2.5 py-1.5 text-xs text-ink">
          A link is a lead, not proof: families, accountant&apos;s offices and small landlords also
          connect unrelated customers.
        </p>
      )}
    </CaseSection>
  );
}
