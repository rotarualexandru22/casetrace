import { funnelRule } from "./rules/funnel.js";
import { highRiskJurisdictionRule } from "./rules/high-risk-jurisdiction.js";
import { p2pCryptoRule } from "./rules/p2p-crypto.js";
import { passThroughRule } from "./rules/pass-through.js";
import { profileDeviationRule } from "./rules/profile-deviation.js";
import { shellCompanyRule } from "./rules/shell-company.js";
import { structuringRule } from "./rules/structuring.js";
import type { RegisteredRule } from "./types.js";

// Every rule the engine knows; adding a rule means adding one file and one line here.
export const RULES: readonly RegisteredRule[] = [
  structuringRule,
  passThroughRule,
  funnelRule,
  highRiskJurisdictionRule,
  profileDeviationRule,
  shellCompanyRule,
  p2pCryptoRule,
];

const byCode = new Map(RULES.map((rule) => [rule.code, rule]));

export function findRule(code: string): RegisteredRule | undefined {
  return byCode.get(code);
}
