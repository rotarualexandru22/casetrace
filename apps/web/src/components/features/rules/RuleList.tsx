"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { TYPOLOGY_LABELS } from "@/components/features/alerts/labels";
import { PageHeader } from "@/components/layout/PageHeader";
import { ServerNotice } from "@/components/layout/ServerNotice";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { Table, Td, Th } from "@/components/ui/Table";
import { useSlow } from "@/hooks/use-slow";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { ruleApi } from "@/lib/rule-api";
import { formatRate, PRECISION_NOTE, SEVERITY_LABELS } from "./labels";

// Every rule with the version in use and how its stored alerts score against the labels.
export function RuleList() {
  const rules = useQuery({ queryKey: ["rules"], queryFn: api.rules, refetchOnMount: "always" });
  const performance = useQuery({
    queryKey: ["rules", "performance"],
    queryFn: ruleApi.performance,
    refetchOnMount: "always",
  });
  const slow = useSlow(rules.isFetching || performance.isFetching);
  const failed = rules.isError ? rules.error : performance.isError ? performance.error : null;
  const figures = new Map(performance.data?.data.map((row) => [row.code, row.figures]));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        title="Rules"
        context="Thresholds in use, and how the stored alerts score against the synthetic labels."
      />
      <div className="min-h-0 flex-1 overflow-auto bg-paper">
        {slow && (
          <div className="px-6 py-4">
            <ServerNotice />
          </div>
        )}
        {(rules.isPending || performance.isPending) && !failed && (
          <div className="px-6 py-4">
            <Spinner label="Loading the rules" />
          </div>
        )}
        {failed && (
          <div className="px-6 py-4">
            <Notice
              tone="error"
              action={
                <Button
                  onClick={() => {
                    void rules.refetch();
                    void performance.refetch();
                  }}
                >
                  Retry
                </Button>
              }
            >
              {failed.message}
            </Notice>
          </div>
        )}
        {rules.data && performance.data && (
          <>
            <Table>
              <thead>
                <tr>
                  <Th className="pl-6">Rule</Th>
                  <Th>Typology</Th>
                  <Th>Severity</Th>
                  <Th>Enabled</Th>
                  <Th className="text-right">Version</Th>
                  <Th>Changed (UTC)</Th>
                  <Th className="text-right">Alerts</Th>
                  <Th className="text-right">Customers</Th>
                  <Th className="text-right">True pos.</Th>
                  <Th className="text-right">Other typology</Th>
                  <Th className="text-right">False pos.</Th>
                  <Th className="text-right">Precision</Th>
                  <Th className="text-right">Recall</Th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {rules.data.data.map((rule) => {
                  const f = figures.get(rule.code);
                  return (
                    <tr key={rule.code} className="hover:bg-band">
                      <Td className="pl-6">
                        <Link
                          href={`/rules/${rule.code}`}
                          className="font-mono text-xs font-medium underline"
                        >
                          {rule.code}
                        </Link>
                        <span className="block text-ink-secondary">{rule.name}</span>
                      </Td>
                      <Td>{TYPOLOGY_LABELS[rule.typology]}</Td>
                      <Td>{SEVERITY_LABELS[rule.severity]}</Td>
                      <Td>{rule.enabled ? "Yes" : "No"}</Td>
                      <Td className="text-right">v{rule.version}</Td>
                      <Td className="whitespace-nowrap">{formatDate(rule.updatedAt)}</Td>
                      <Td className="text-right">{f?.alerts ?? "—"}</Td>
                      <Td className="text-right">{f?.customersFlagged ?? "—"}</Td>
                      <Td className="text-right">{f?.truePositives ?? "—"}</Td>
                      <Td className="text-right">{f?.otherTypology ?? "—"}</Td>
                      <Td className="text-right">{f?.falsePositives ?? "—"}</Td>
                      <Td className="text-right">{f ? formatRate(f.precision) : "—"}</Td>
                      <Td className="text-right">{f ? formatRate(f.recall) : "—"}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <p className="max-w-[70ch] px-6 py-3 text-xs text-ink-secondary">
              Stored alerts of all versions. {PRECISION_NOTE} Labels are visible only here, and only
              as totals.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
