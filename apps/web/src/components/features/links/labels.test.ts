import { describe, expect, it } from "vitest";
import { customerReference, formatAddress, reasonText } from "./labels";

describe("link labels", () => {
  it("formats references and addresses", () => {
    expect(customerReference(42)).toBe("CU-0042");
    expect(
      formatAddress({ line: "12 Canal Street", postalCode: "1011 AB", city: "Amsterdam" }),
    ).toBe("12 Canal Street, 1011 AB Amsterdam");
    expect(formatAddress(null)).toBe("Not recorded");
  });

  it("says what two customers have in common", () => {
    expect(
      reasonText({
        kind: "shared_related_party",
        name: "Ada Byrne",
        subjectRoles: ["director", "owner"],
        linkedRoles: ["owner"],
      }),
    ).toBe("Ada Byrne: director and owner of the subject, owner of this customer.");
    expect(
      reasonText({
        kind: "shared_counterparty",
        counterpartyName: "Masson GIE",
        counterpartyCountry: "FR",
        subject: { paid: "1300.00", received: "40.00" },
        linked: { paid: "0.00", received: "0.00" },
      }),
    ).toBe(
      "Masson GIE (FR). The subject paid €1,300.00 and received €40.00; this customer moved nothing.",
    );
  });
});
