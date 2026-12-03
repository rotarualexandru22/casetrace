import {
  CASE_TEXT_MAX_LENGTH,
  type CustomerDetail,
  type SarSections,
  type Transaction,
} from "@casetrace/shared";

export interface PrefillAlert {
  id: number;
  ruleName: string;
  summary: string;
  periodStart: Date;
  periodEnd: Date;
}

const MAX_COUNTERPARTIES = 15;
const PERIOD_PREFIX = "Flagged activity from ";

const day = (value: string | number | Date) => new Date(value).toISOString().slice(0, 10);
const unique = (values: string[]) => [...new Set(values)].sort();
const fit = (lines: string[]) => lines.join("\n").slice(0, CASE_TEXT_MAX_LENGTH);

function period(alerts: PrefillAlert[]): string[] {
  if (!alerts.length) return [];
  const from = Math.min(...alerts.map((a) => a.periodStart.getTime()));
  const to = Math.max(...alerts.map((a) => a.periodEnd.getTime()));
  return [`${PERIOD_PREFIX}${day(from)} to ${day(to)}.`];
}

const activityLine = (a: PrefillAlert) =>
  `AL-${String(a.id).padStart(4, "0")} ${a.ruleName}: ${a.summary}`;

// Adds later alerts to a draft's What and When, keeping everything the author wrote.
export function extendSections(
  current: Pick<SarSections, "activity" | "timing">,
  added: PrefillAlert[],
  all: PrefillAlert[],
) {
  const kept = current.timing.split("\n").filter((line) => line && !line.startsWith(PERIOD_PREFIX));
  return {
    activity: fit([current.activity, ...added.map(activityLine)].filter(Boolean)),
    timing: fit([...period(all), ...kept]),
  };
}

// Starting text for a new SAR: facts from the records. Summary and reason are left to the author.
export function prefillSections(
  profile: CustomerDetail,
  transactions: Transaction[],
  alerts: PrefillAlert[],
): SarSections {
  const parties = unique(transactions.flatMap((t) => t.counterparty?.name ?? []));
  const countries = unique(transactions.flatMap((t) => t.counterparty?.country ?? []));
  const channels = unique(transactions.map((t) => t.channel));
  const accounts = profile.accounts.map((a) => `${a.iban} (${a.status})`).join(", ");

  const who = [
    `${profile.name} (${profile.type}, ${profile.country}), risk rating ${profile.riskRating}.`,
    `Declared activity: ${profile.declaredActivity}.`,
    `Expected monthly volume: EUR ${profile.expectedMonthlyVolume}.`,
    `Customer since ${day(profile.onboardedAt)}.`,
    `Accounts: ${accounts || "none"}.`,
    ...(parties.length
      ? [`Counterparties: ${parties.slice(0, MAX_COUNTERPARTIES).join(", ")}.`]
      : []),
  ];
  const locations = [
    `Customer country: ${profile.country}.`,
    ...(channels.length ? [`Channels: ${channels.join(", ")}.`] : []),
    ...(countries.length ? [`Counterparty countries: ${countries.join(", ")}.`] : []),
  ];

  return {
    summary: "",
    who: fit(who),
    locations: fit(locations),
    reason: "",
    activity: fit(alerts.map(activityLine)),
    timing: fit(period(alerts)),
    method: "",
  };
}
