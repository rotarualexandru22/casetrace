import { formatAddress } from "@/components/features/links/labels";
import type { CustomerDetail } from "@casetrace/shared";
import { Facts } from "@/components/features/alerts/DrawerSection";
import { capitalize, countryName } from "@/components/features/alerts/labels";
import { formatDate, formatMoney } from "@/lib/format";
import { CaseSection } from "./CaseSection";

export function CaseProfile({ profile }: { profile: CustomerDetail }) {
  return (
    <CaseSection title="Customer profile">
      <Facts
        items={[
          ["Name", profile.name],
          ["Type", capitalize(profile.type)],
          ["Country", `${countryName(profile.country)} (${profile.country})`],
          ["Address", formatAddress(profile.address)],
          ["Customer risk rating", capitalize(profile.riskRating)],
          ["Declared activity", profile.declaredActivity],
          ["Expected monthly volume", formatMoney(profile.expectedMonthlyVolume)],
          ["Onboarded", formatDate(profile.onboardedAt)],
          [
            "Accounts",
            <ul key="accounts">
              {profile.accounts.map((account) => (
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
    </CaseSection>
  );
}
