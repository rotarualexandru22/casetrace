"use client";

import {
  CASE_PRIORITIES,
  CASE_TEXT_MAX_LENGTH,
  saveSarRequestSchema,
  submitSarRequestSchema,
  type CasePriority,
  type SarDetail,
  type SarSection,
  type SessionUser,
} from "@casetrace/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { caseReference, PRIORITY_LABELS } from "@/components/features/cases/labels";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Select } from "@/components/ui/Select";
import { Stepper } from "@/components/ui/Stepper";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";
import { alertReference } from "@/lib/format";
import { sarApi } from "@/lib/sar-api";
import { DEFAULT_SARS, sarSearch } from "@/lib/sar-params";
import { DiscardControls } from "./DiscardControls";
import { DraftAlerts } from "./DraftAlerts";
import {
  isRequired,
  isStepDone,
  stepErrors,
  SAR_STEPS,
  sarReference,
  SECTION_HINTS,
  SECTION_LABELS,
  SECTION_ORDER,
  stepOfSection,
  type SarStepName,
} from "./labels";
import type { SaveSar } from "./use-sar-change";

type Destination = "me" | "queue";
type Errors = Partial<Record<SarSection, string>>;

const PRIORITY_OPTIONS = CASE_PRIORITIES.map((value) => ({ value, label: PRIORITY_LABELS[value] }));
const LAST = SAR_STEPS.length - 1;

// What each step is for, said once under its heading.
const STEP_INTROS: Record<SarStepName, string> = {
  Customer: "Check who the SAR is about. These two sections start from the customer profile.",
  "What happened":
    "Describe the activity. Only the summary is required; the rest helps the reader.",
  "Why and evidence": "Say why it is suspicious, and check the alerts filed with it.",
  "Review and file":
    "Read the SAR as the next person will. A SAR is filed once and cannot be changed afterwards.",
};

// The author's draft as guided steps; required sections are checked here, then again by the API.
export function SarEditor({
  sar,
  user,
  save,
}: {
  sar: SarDetail;
  user: SessionUser;
  save: SaveSar;
}) {
  const router = useRouter();
  const client = useQueryClient();
  const notify = useToast();
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [sections, setSections] = useState(sar.sections);
  const [priority, setPriority] = useState<CasePriority>(sar.priority);
  const [errors, setErrors] = useState<Errors>({});
  // The copy the text was typed on; it moves only when this form's own change is saved.
  const [version, setVersion] = useState(sar.version);
  const [dirty, setDirty] = useState(false);
  const stale = version !== sar.version;
  const step = SAR_STEPS[stepIndex]!;

  // Closing or reloading the tab with unsaved text asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Opens a step, then focuses one of its fields or else its heading once it is on screen.
  function goTo(index: number, section?: SarSection) {
    setStepIndex(index);
    requestAnimationFrame(() => {
      const target = section
        ? form.current?.querySelector<HTMLElement>(`#sar-${section}`)
        : heading.current;
      target?.focus();
    });
  }
  // Moves forward only past complete steps: the first incomplete one on the way is shown, with
  // its problems in red and the first of them focused. Going back is always allowed.
  function advanceTo(target: number) {
    for (let index = stepIndex; index < target; index += 1) {
      const problems = stepErrors(SAR_STEPS[index]!.name, sections);
      const first = SECTION_ORDER.find((section) => problems[section]);
      if (first) {
        setErrors((current) => ({ ...current, ...problems }));
        goTo(index, first);
        return;
      }
    }
    goTo(target);
  }
  const stepIndexOf = (section: SarSection) =>
    SAR_STEPS.findIndex((item) => item.name === stepOfSection(section));

  const adopt = (next: SarDetail) => {
    setVersion(next.version);
    setDirty(false);
  };
  function reload() {
    setSections(sar.sections);
    setPriority(sar.priority);
    setErrors({});
    adopt(sar);
  }
  const joins = sar.customerCase;
  const canTake = user.role === "analyst" && !joins;

  const discard = useMutation({
    mutationFn: () => sarApi.discard(sar.id),
    onSuccess: () => {
      client.removeQueries({ queryKey: ["sar", sar.id] });
      setDirty(false);
      void client.invalidateQueries({ queryKey: ["sars"] });
      notify(`${sarReference(sar.id)} discarded.`);
      router.push("/sars?view=mine");
    },
    onError: (error) => notify(error.message, "error"),
  });

  // Shows each problem under its section, then opens the step of the first and focuses it.
  function showErrors(issues: { path: PropertyKey[]; message: string }[]) {
    const next: Errors = {};
    for (const issue of issues) {
      const section = SECTION_ORDER.find((value) => value === issue.path[1]);
      if (section) next[section] ??= issue.message;
    }
    setErrors(next);
    const first = SECTION_ORDER.find((section) => next[section]);
    if (first) goTo(stepIndexOf(first), first);
  }

  async function saveDraft() {
    const parsed = saveSarRequestSchema.safeParse({ version, sections, priority });
    if (!parsed.success) return showErrors(parsed.error.issues);
    setErrors({});
    // Saving closes the form and shows the author's drafts, where this one now sits; a failure is
    // already reported by the shared save hook, and the form stays open.
    const saved = await save
      .mutateAsync({ run: () => sarApi.save(sar.id, parsed.data), message: "Draft saved." })
      .catch(() => undefined);
    if (!saved) return;
    adopt(saved);
    router.push(`/sars?${sarSearch({ ...DEFAULT_SARS, view: "mine", status: "draft" })}`);
  }

  function file(destination: Destination) {
    const parsed = submitSarRequestSchema.safeParse({ version, sections, priority, destination });
    if (!parsed.success) return showErrors(parsed.error.issues);
    setErrors({});
    save.mutate({ run: () => sarApi.submit(sar.id, parsed.data), message: "SAR filed." });
  }

  const busy = save.isPending || discard.isPending;

  const field = (section: SarSection) => (
    <Textarea
      key={section}
      id={`sar-${section}`}
      label={`${SECTION_LABELS[section]}${isRequired(section) ? " (required)" : ""}`}
      hint={errors[section] ? undefined : SECTION_HINTS[section]}
      rows={section === "who" || section === "reason" ? 5 : 3}
      maxLength={CASE_TEXT_MAX_LENGTH}
      value={sections[section]}
      onChange={(event) => {
        setSections({ ...sections, [section]: event.target.value });
        // A problem shown in red goes away once the author starts fixing it.
        if (errors[section]) setErrors((current) => ({ ...current, [section]: undefined }));
        setDirty(true);
      }}
      error={errors[section]}
    />
  );

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => event.preventDefault()}
      className="flex flex-col gap-5"
    >
      <Stepper
        label="SAR steps"
        steps={SAR_STEPS.map(({ name }) => ({ name, done: isStepDone(name, sections) }))}
        current={step.name}
        onSelect={(name) => {
          const target = SAR_STEPS.findIndex((item) => item.name === name);
          if (target <= stepIndex) goTo(target);
          else advanceTo(target);
        }}
      />
      {stale && (
        <Notice tone="caution" action={<Button onClick={reload}>Load the latest</Button>}>
          This draft changed elsewhere. Loading it replaces the text below.
        </Notice>
      )}

      <div className="flex flex-col gap-1">
        <h2 ref={heading} tabIndex={-1} className="text-xl font-extrabold tracking-[-0.01em]">
          {step.name}
        </h2>
        <p className="text-ink-secondary">{STEP_INTROS[step.name]}</p>
      </div>

      {/* Every step stays mounted, so typed text and focus targets survive moving between them. */}
      {SAR_STEPS.map((item, index) => (
        <div key={item.name} hidden={index !== stepIndex} className="flex flex-col gap-4">
          {item.name === "Customer" && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md border border-rule-hair bg-band px-4 py-3">
              <dt className="text-ink-secondary">Customer</dt>
              <dd className="font-semibold">{sar.customer.name}</dd>
              <dt className="text-ink-secondary">Risk rating</dt>
              <dd className="capitalize">{sar.customer.riskRating}</dd>
              <dt className="text-ink-secondary">SAR</dt>
              <dd className="font-mono text-xs font-medium">{sarReference(sar.id)}</dd>
            </dl>
          )}
          {item.sections.map(field)}
          {item.name === "Why and evidence" && (
            <>
              <DraftAlerts
                sar={sar}
                userId={user.id}
                busy={busy}
                onRemove={(alertId) =>
                  save.mutate(
                    { run: () => sarApi.removeAlert(sar.id, alertId), message: "Alert removed." },
                    // Unsaved text stays; only the version moves on if nothing else had changed.
                    { onSuccess: (next) => !stale && setVersion(next.version) },
                  )
                }
              />
              {sar.alerts.length === 0 && (
                <Select
                  id="sar-priority"
                  label="Priority"
                  fieldClassName="max-w-40"
                  options={PRIORITY_OPTIONS}
                  value={priority}
                  onChange={(e) => {
                    setPriority(CASE_PRIORITIES.find((v) => v === e.target.value) ?? "medium");
                    setDirty(true);
                  }}
                />
              )}
            </>
          )}
          {item.name === "Review and file" && (
            <ReviewSections
              sections={sections}
              alerts={sar.alerts.map((alert) => `${alertReference(alert.id)} ${alert.rule.name}`)}
              priority={sar.alerts.length === 0 ? PRIORITY_LABELS[priority] : undefined}
              onEdit={(section) => goTo(stepIndexOf(section), section)}
            />
          )}
        </div>
      ))}

      {stepIndex === LAST && (
        <p className="text-ink-secondary">
          {joins
            ? `This customer has an open case, ${caseReference(joins.id, joins.originAlertId)}. The filed SAR goes to its owner.`
            : "File it to take it on yourself, or to the queue for any analyst."}
        </p>
      )}

      {/* Back, save and discard on the left; the one way forward on the right. */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule-hair pt-4">
        <div className="flex flex-wrap gap-2">
          {stepIndex > 0 && (
            <Button disabled={busy} onClick={() => goTo(stepIndex - 1)}>
              Back
            </Button>
          )}
          <Button disabled={busy} onClick={() => void saveDraft()}>
            Save draft
          </Button>
          <DiscardControls
            busy={busy}
            discarding={discard.isPending}
            onDiscard={() => discard.mutate()}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {stepIndex < LAST ? (
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => advanceTo(stepIndex + 1)}
              className="text-sm"
            >
              Next: {SAR_STEPS[stepIndex + 1]!.name}
            </Button>
          ) : (
            <>
              <Button
                variant={canTake ? "secondary" : "primary"}
                disabled={busy}
                onClick={() => file("queue")}
                className="text-sm"
              >
                {joins ? "File SAR" : "File to the queue"}
              </Button>
              {canTake && (
                <Button
                  variant="primary"
                  busy={save.isPending}
                  disabled={busy}
                  onClick={() => file("me")}
                  className="text-sm"
                >
                  File and take it
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </form>
  );
}

// The SAR read back before filing; a missing required section says so and links to its step.
function ReviewSections({
  sections,
  alerts,
  priority,
  onEdit,
}: {
  sections: Record<SarSection, string>;
  alerts: string[];
  priority: string | undefined;
  onEdit: (section: SarSection) => void;
}) {
  return (
    <dl className="flex flex-col divide-y divide-rule-hair rounded-md border border-rule-hair">
      {SECTION_ORDER.map((section) => {
        const text = sections[section].trim();
        const missing = !text && isRequired(section);
        return (
          <div key={section} className="flex items-start justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <dt className="text-xs font-semibold text-ink-secondary">
                {SECTION_LABELS[section]}
              </dt>
              <dd
                className={`max-w-[70ch] break-words whitespace-pre-wrap ${
                  missing ? "font-semibold text-red" : text ? "" : "text-ink-secondary"
                }`}
              >
                {text || (missing ? "Missing: required to file." : "Not written (optional).")}
              </dd>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onEdit(section)}
              aria-label={`Edit ${SECTION_LABELS[section]}`}
            >
              Edit
            </Button>
          </div>
        );
      })}
      <div className="px-4 py-3">
        <dt className="text-xs font-semibold text-ink-secondary">Alerts filed with it</dt>
        <dd>{alerts.length ? alerts.join(" · ") : "None"}</dd>
        {priority && (
          <>
            <dt className="mt-2 text-xs font-semibold text-ink-secondary">Priority</dt>
            <dd>{priority}</dd>
          </>
        )}
      </div>
    </dl>
  );
}
