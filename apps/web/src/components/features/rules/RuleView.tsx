"use client";

import {
  RULE_CHANGE_REASON_MAX_LENGTH,
  RULE_CHANGE_REASON_MIN_LENGTH,
  type DryRunResult as Result,
  type RuleDetail,
} from "@casetrace/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { DrawerSection, Facts } from "@/components/features/alerts/DrawerSection";
import { TYPOLOGY_LABELS } from "@/components/features/alerts/labels";
import { PageHeader } from "@/components/layout/PageHeader";
import { ServerNotice } from "@/components/layout/ServerNotice";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";
import { useSlow } from "@/hooks/use-slow";
import { ApiError } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { ruleApi } from "@/lib/rule-api";
import { toFormValues, toParams, type FormValues } from "@/lib/rule-form";
import { DryRunResult } from "./DryRunResult";
import { SEVERITY_LABELS } from "./labels";
import { ParamField } from "./ParamField";
import { VersionHistory } from "./VersionHistory";

const ruleKey = (code: string) => ["rule", code];

// Params in the form's key order; jsonb stores keys in its own order, so compare through this.
const normalised = (rule: RuleDetail, values: FormValues) =>
  JSON.stringify(toParams(rule.fields, values).params);

// A rule's page: parameters with a dry run before saving, and the version history.
export function RuleView({ code }: { code: string }) {
  const query = useQuery({
    queryKey: ruleKey(code),
    queryFn: () => ruleApi.detail(code),
    refetchOnMount: "always",
    // A refetch after another admin's save would remount the editor and drop unsaved edits;
    // the version check on save reports that case instead.
    refetchOnWindowFocus: false,
  });
  const slow = useSlow(query.isFetching);
  const rule = query.data;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto">
      <PageHeader
        title={rule?.name ?? "Rule"}
        context={
          rule ? (
            <>
              <span className="font-mono text-xs">{rule.code}</span> ·{" "}
              {TYPOLOGY_LABELS[rule.typology]} · version {rule.version}
            </>
          ) : undefined
        }
        actions={
          <Link href="/rules" className="text-blue underline">
            All rules
          </Link>
        }
      />
      {slow && (
        <div className="px-6 py-4">
          <ServerNotice />
        </div>
      )}
      {query.isPending && (
        <div className="px-6 py-4">
          <Spinner label="Loading the rule" />
        </div>
      )}
      {query.isError && (
        <div className="px-6 py-4">
          <Notice tone="error" action={<Button onClick={() => void query.refetch()}>Retry</Button>}>
            {query.error.message}
          </Notice>
        </div>
      )}
      {/* A saved version remounts the editor, so the form starts from the new values. */}
      {rule && (
        <div className="mx-6 mt-4 mb-8 rounded-md border border-rule-hair bg-paper">
          <RuleEditor key={rule.version} rule={rule} onReload={() => void query.refetch()} />
        </div>
      )}
    </div>
  );
}

function RuleEditor({ rule, onReload }: { rule: RuleDetail; onReload: () => void }) {
  const queryClient = useQueryClient();
  const notify = useToast();
  const [values, setValues] = useState<FormValues>(() => toFormValues(rule.fields, rule.params));
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  // The dry run and the exact params it was run for; editing a value makes it stale.
  const [checked, setChecked] = useState<{ result: Result; params: string } | null>(null);

  const { params, errors: numberErrors } = toParams(rule.fields, values);
  const proposed = normalised(rule, values);
  const unchanged = proposed === normalised(rule, toFormValues(rule.fields, rule.params));
  const current = checked?.params === proposed;

  const dryRun = useMutation({
    mutationFn: (sent: Record<string, unknown>) => ruleApi.dryRun(rule.code, sent),
    onSuccess: (result, sent) => setChecked({ result, params: JSON.stringify(sent) }),
  });
  const save = useMutation({
    mutationFn: () =>
      ruleApi.save(rule.code, { params, expectedVersion: rule.version, reason: reason.trim() }),
    onSuccess: (saved) => {
      queryClient.setQueryData(ruleKey(rule.code), saved);
      void queryClient.invalidateQueries({ queryKey: ["rules"] });
      notify(`Saved as version ${saved.version}.`);
    },
  });

  const serverErrors = {
    ...(dryRun.error instanceof ApiError ? dryRun.error.fieldErrors : {}),
    ...(save.error instanceof ApiError ? save.error.fieldErrors : {}),
  };
  const fieldError = (key: string) => localErrors[key] ?? serverErrors[key]?.[0];
  const conflict = save.error instanceof ApiError && save.error.code === "version_conflict";
  const reasonShort = reason.trim().length < RULE_CHANGE_REASON_MIN_LENGTH;

  const edit = (next: FormValues) => {
    setValues(next);
    setLocalErrors({});
    dryRun.reset();
    save.reset();
  };
  const runDryRun = () => {
    setLocalErrors(numberErrors);
    if (Object.keys(numberErrors).length === 0) dryRun.mutate(params);
  };

  return (
    <>
      <DrawerSection inset="px-6" number={1} title="Rule">
        <p className="max-w-[70ch]">{rule.description}</p>
        <Facts
          items={[
            ["Severity", SEVERITY_LABELS[rule.severity]],
            ["Version in use", `v${rule.version}, since ${formatDateTime(rule.updatedAt)} UTC`],
          ]}
        />
      </DrawerSection>

      <DrawerSection inset="px-6" number={2} title="Parameters">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            runDryRun();
          }}
        >
          <div className="grid max-w-4xl grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
            {rule.fields.map((field) => (
              <ParamField
                key={field.key}
                field={field}
                value={values[field.key] ?? ""}
                inUse={rule.params[field.key]}
                error={fieldError(field.key)}
                disabled={dryRun.isPending || save.isPending}
                onChange={(value) => edit({ ...values, [field.key]: value })}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" busy={dryRun.isPending}>
              Run dry run
            </Button>
            <Button
              variant="ghost"
              onClick={() => edit(toFormValues(rule.fields, rule.defaultParams))}
            >
              Restore defaults
            </Button>
            <Button
              variant="ghost"
              disabled={unchanged}
              onClick={() => edit(toFormValues(rule.fields, rule.params))}
            >
              Undo changes
            </Button>
          </div>
          {dryRun.isError && Object.keys(serverErrors).length === 0 && (
            <Notice tone="error">{dryRun.error.message}</Notice>
          )}
        </form>
      </DrawerSection>

      <DrawerSection inset="px-6" number={3} title="Dry run">
        {checked ? (
          <>
            {!current && (
              <Notice>The values changed after this dry run. Run it again before saving.</Notice>
            )}
            <DryRunResult result={checked.result} version={rule.version} />
          </>
        ) : (
          <p className="text-ink-secondary">
            Run a dry run to compare these values with the ones in use. It writes no alerts.
          </p>
        )}
      </DrawerSection>

      <DrawerSection inset="px-6" number={4} title="Save as a new version">
        <form
          className="flex max-w-2xl flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <Textarea
            id="rule-reason"
            label="Reason for the change"
            rows={2}
            value={reason}
            maxLength={RULE_CHANGE_REASON_MAX_LENGTH}
            error={save.error instanceof ApiError ? save.error.fieldErrors.reason?.[0] : undefined}
            hint={`At least ${RULE_CHANGE_REASON_MIN_LENGTH} characters. Kept in the version history and the audit trail.`}
            disabled={save.isPending}
            onChange={(event) => setReason(event.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              variant="primary"
              busy={save.isPending}
              disabled={unchanged || !current || reasonShort}
            >
              Save as version {rule.version + 1}
            </Button>
            <p className="text-xs text-ink-secondary">
              {unchanged
                ? "These are the values in use."
                : !current
                  ? "Run a dry run of these values first."
                  : reasonShort
                    ? "Give a reason."
                    : "New alerts from the next run will use this version. Existing alerts stay as they are."}
            </p>
          </div>
          {save.isError && (
            <Notice
              tone="error"
              action={conflict ? <Button onClick={onReload}>Reload</Button> : undefined}
            >
              {save.error.message}
            </Notice>
          )}
        </form>
      </DrawerSection>

      <DrawerSection inset="px-6" number={5} title="Version history">
        <VersionHistory rule={rule} />
      </DrawerSection>
      <div className="h-6 shrink-0" />
    </>
  );
}
