const ACTION_LABELS: Record<string, string> = {
  "case.created": "Case opened",
  "case.started": "Investigation started",
  "case.sar_added": "SAR added to the case",
  "case.alerts_added": "Alerts added",
  "case.priority_changed": "Priority changed",
  "case.note_added": "Note added",
  "case.rfi_sent": "RFI sent",
  "case.awaiting_rfi": "Waiting for the RFI",
  "case.rfi_reminder_recorded": "RFI reminder recorded",
  "case.rfi_response_recorded": "RFI reply recorded",
  "case.rfi_reply_simulated": "RFI reply simulated",
  "case.rfi_fast_forwarded": "Demo: time moved forward",
  "case.rfi_decided": "RFI assessed",
  "case.rfi_closed": "RFI closed",
  "case.scope_saved": "Scope saved",
  "case.red_flag_decided": "Red flag decided",
  "case.analysis_saved": "Analysis saved",
  "case.decision_saved": "Decision saved",
  "case.submitted_to_qa": "Sent to QA",
  "case.approved": "Approved by QA and closed",
  "case.returned": "Returned by QA",
  "case.reopened_for_investigation": "Returned to investigation by an upgrade",
};

// A readable name for an audit action; unlisted ones are spelled out from their code.
export function actionLabel(action: string): string {
  const listed = ACTION_LABELS[action];
  if (listed) return listed;
  const words = action.replace(/^[a-z]+\./, "").replaceAll("_", " ");
  const subject = action.split(".")[0] === "sar" ? "SAR" : (action.split(".")[0] ?? "");
  return `${subject.charAt(0).toUpperCase()}${subject.slice(1)}: ${words}`;
}
