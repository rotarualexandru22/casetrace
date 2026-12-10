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
            <li key={customer.id} className="flex flex-col gap-1 border-b border-rule-hair py-2">
              <p>
                <span className="font-mono text-xs font-medium">
                  {customerReference(customer.id)}
                </span>{" "}
                <span className="font-semibold">{customer.name}</span>
              </p>
              <p className="text-ink-secondary">
                {capitalize(customer.type)} · {countryName(customer.country)} ·{" "}
                {capitalize(customer.riskRating)} risk ·{customer.openAlerts} open{" "}
                {customer.openAlerts === 1 ? "alert" : "alerts"}
              </p>
              {customer.case && (
                <p>
                  <Link href={`/cases/${customer.case.id}`} className="underline">
                    {caseReference(customer.case.id)}
                  </Link>{" "}
                  <span className="text-ink-secondary">
                    {CASE_STATUS_LABELS[customer.case.status]}
                  </span>
                </p>
              )}
              <dl className="flex flex-col gap-1">
                {customer.reasons.map((reason, index) => (
                  <div key={index}>
                    <dt className="text-xs font-semibold">{REASON_TITLES[reason.kind]}</dt>
                    <dd>{reasonText(reason)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
      {query.data && (
        <p className="text-xs text-ink-secondary">
          A link is a lead, not proof: families, accountants&apos; offices and small landlords also
          connect unrelated customers.
        </p>
      )}
    </CaseSection>
  );
}
