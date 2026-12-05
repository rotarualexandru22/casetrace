"use client";

import {
  CASE_TEXT_MAX_LENGTH,
  QA_CHECKS,
  QA_RETURN_REASONS,
  qaReviewRequestSchema,
  type QaCheck,
  type QaResult,
  type QaReturnReason,
} from "@casetrace/shared";
import { useRef, useState } from "react";
import type { SaveCase } from "@/components/features/cases/use-case-change";
import { fieldErrors } from "@/components/features/investigation/field-errors";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { caseApi } from "@/lib/case-api";
import { QA_CHECK_LABELS, RETURN_REASON_LABELS } from "./labels";

type Answers = Partial<Record<QaCheck, "pass" | "fail">>;

// The checklist and the decision: approve when everything passes, otherwise return with reasons.
export function ReviewForm({
  caseId,
  submissionId,
  save,
}: {
  caseId: number;
  submissionId: number;
  save: SaveCase;
}) {
  const [answers, setAnswers] = useState<Answers>({});
  const [reasons, setReasons] = useState<QaReturnReason[]>([]);
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const form = useRef<HTMLFormElement>(null);
  const failing = QA_CHECKS.some((check) => answers[check] === "fail");

  function decide(result: QaResult) {
    const unanswered = QA_CHECKS.find((check) => !answers[check]);
    if (unanswered) {
      setErrors({ checklist: "Mark every check as pass or fail." });
      form.current?.querySelector<HTMLElement>(`input[name="${unanswered}"]`)?.focus();
      return;
    }
    const parsed = qaReviewRequestSchema.safeParse({
      submissionId,
      checklist: answers,
      result,
      reasons: result === "returned" ? reasons : [],
      comment,
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    save.mutate({
      run: () => caseApi.review(caseId, parsed.data),
      message: result === "approved" ? "Case approved and closed." : "Case returned to its owner.",
    });
  }

  return (
    <form
      ref={form}
      onSubmit={(e) => e.preventDefault()}
      noValidate
      className="flex max-w-3xl flex-col gap-3"
    >
      <div className="flex flex-col">
        {QA_CHECKS.map((check) => (
          <fieldset
            key={check}
            className="flex flex-wrap items-center justify-between gap-2 border-b border-rule-hair py-1.5"
          >
            <legend className="float-left">{QA_CHECK_LABELS[check]}</legend>
            <div className="flex gap-3">
              {(["pass", "fail"] as const).map((value) => (
                <label key={value} className="flex items-center gap-1">
                  <input
                    type="radio"
                    name={check}
                    checked={answers[check] === value}
                    onChange={() => setAnswers({ ...answers, [check]: value })}
                  />
                  {value === "pass" ? "Pass" : "Fail"}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        {errors.checklist && (
          <p role="alert" className="text-xs text-red">
            {errors.checklist}
          </p>
        )}
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-xs font-semibold text-ink-secondary">Reasons for a return</legend>
        {QA_RETURN_REASONS.map((reason) => (
          <label key={reason} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={reasons.includes(reason)}
              onChange={(e) =>
                setReasons(
                  e.target.checked ? [...reasons, reason] : reasons.filter((r) => r !== reason),
                )
              }
            />
            {RETURN_REASON_LABELS[reason]}
          </label>
        ))}
        {errors.reasons && (
          <p role="alert" className="text-xs text-red">
            {errors.reasons}
          </p>
        )}
      </fieldset>
      <Textarea
        id="review-comment"
        label="Comment (required for a return)"
        rows={3}
        maxLength={CASE_TEXT_MAX_LENGTH}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        error={errors.comment}
      />
      {errors.result && (
        <p role="alert" className="text-xs text-red">
          {errors.result}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          busy={save.isPending}
          disabled={failing}
          onClick={() => decide("approved")}
        >
          Approve and close
        </Button>
        <Button disabled={save.isPending} onClick={() => decide("returned")}>
          Return to analyst
        </Button>
        {failing && (
          <p className="text-xs text-ink-secondary">A failed check rules out approval.</p>
        )}
      </div>
    </form>
  );
}
