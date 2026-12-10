"use client";

import { formatAddress } from "@/components/features/links/labels";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { api } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { DrawerSection, Facts } from "./DrawerSection";
import { capitalize, countryName } from "./labels";

// Section 4: who the alert is about, loaded separately so the evidence never waits for it.
export function SubjectSection({ customerId }: { customerId: number }) {
  const customer = useQuery({
    queryKey: ["customer", customerId],
    queryFn: () => api.customer(customerId),
  });
  const data = customer.data;

  return (
    <DrawerSection number={4} title="Subject">
      {customer.isPending && <Spinner label="Loading customer" />}
      {customer.isError && (
        <Notice
          tone="error"
          action={<Button onClick={() => void customer.refetch()}>Retry</Button>}
        >
          The customer profile could not be loaded.
        </Notice>
      )}
      {data && (
        <Facts
          items={[
            ["Name", data.name],
            ["Type", capitalize(data.type)],
            ["Country", `${countryName(data.country)} (${data.country})`],
            ["Address", formatAddress(data.address)],
            ["Customer risk rating", capitalize(data.riskRating)],
            ["Declared activity", data.declaredActivity],
            ["Expected monthly volume", formatMoney(data.expectedMonthlyVolume)],
            ["Onboarded", formatDate(data.onboardedAt)],
            [
              "Accounts",
              <ul key="accounts">
                {data.accounts.map((account) => (
                  <li key={account.id}>
                    <span className="font-mono text-xs font-medium">{account.iban}</span>
                    <span className="text-ink-secondary">
                      {" "}
                      {account.currency}, {account.status}
                    </span>
                  </li>
                ))}
              </ul>,
            ],
          ]}
        />
      )}
    </DrawerSection>
  );
}
