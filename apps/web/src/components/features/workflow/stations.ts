import type { AlertStatus, CaseStatus, RfiStage, SarSource, SarStatus } from "@casetrace/shared";
import { STATUS_LABELS } from "@/components/features/alerts/labels";
import {
  CASE_STATUS_LABELS,
  caseReference,
  RFI_STAGE_LABELS,
} from "@/components/features/cases/labels";
import {
  SAR_SOURCE_LABELS,
  SAR_STATUS_LABELS,
  sarReference,
} from "@/components/features/sars/labels";

// Stations a record may pass without stopping: an RFI is sent only when the case needs one.
export const OPTIONAL_STATIONS: ReadonlySet<string> = new Set(["RFI"]);

export type StationState = "done" | "current" | "next" | "ended" | "off";

export interface Station {
  label: string;
  state: StationState;
  note?: string | undefined;
}

// Where an alert stands on the line, from its review state and the SAR and case it joined.
export function alertStations(
  status: AlertStatus,
  sarId: number | null | undefined,
  caseId: number | null | undefined,
  caseOriginAlertId?: number | null,
): Station[] {
  if (status === "closed_false_positive") {
    return [
      { label: "Alert", state: "ended", note: STATUS_LABELS[status] },
      { label: "SAR", state: "off" },
      { label: "Case", state: "off" },
      { label: "RFI", state: "off" },
      { label: "QA review", state: "off" },
    ];
  }
  const escalated = status === "escalated";
  // An alert assigned straight into a case never went through a SAR.
  const direct = Boolean(caseId) && !sarId;
  return [
    { label: "Alert", state: escalated ? "done" : "current", note: STATUS_LABELS[status] },
    direct
      ? { label: "SAR", state: "off", note: "Skipped" }
      : {
          label: "SAR",
          state: escalated ? (caseId ? "done" : "current") : "next",
          note: sarId ? sarReference(sarId) : undefined,
        },
    {
      label: "Case",
      state: caseId ? "current" : "next",
      note: caseId ? caseReference(caseId, caseOriginAlertId) : undefined,
    },
    { label: "RFI", state: "next" },
    { label: "QA review", state: "next" },
  ];
}

// Where a case stands on the line, from its status, alerts and requests for information.
export function caseStations(item: {
  status: CaseStatus;
  alertCount: number;
  returned: boolean;
  rfiStage: RfiStage | null;
  rfis: readonly unknown[];
  originAlertId?: number | null;
}): Station[] {
  const { status, alertCount, rfis } = item;
  const closed = status === "closed_reviewed" || status === "closed_escalated";
  const atQa = status === "pending_qa" || closed;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

  const alert: Station =
    alertCount > 0
      ? { label: "Alert", state: "done", note: plural(alertCount, "alert") }
      : { label: "Alert", state: "off", note: "Referral" };
  // A case opened from an alert skipped the SAR station.
  const sar: Station = item.originAlertId
    ? { label: "SAR", state: "off", note: "From the alert" }
    : { label: "SAR", state: "done", note: "Filed" };

  let caseStation: Station;
  let rfi: Station;
  if (status === "pending_rfi") {
    caseStation = { label: "Case", state: "done", note: CASE_STATUS_LABELS[status] };
    rfi = {
      label: "RFI",
      state: "current",
      note: item.rfiStage ? RFI_STAGE_LABELS[item.rfiStage] : undefined,
    };
  } else if (atQa) {
    caseStation = { label: "Case", state: "done" };
    rfi = rfis.length
      ? { label: "RFI", state: "done", note: plural(rfis.length, "RFI") }
      : { label: "RFI", state: "off", note: "None sent" };
  } else {
    caseStation = {
      label: "Case",
      state: "current",
      note: item.returned ? "Returned by QA" : CASE_STATUS_LABELS[status],
    };
    rfi = {
      label: "RFI",
      state: "next",
      note: rfis.length ? `${plural(rfis.length, "RFI")} closed` : "If needed",
    };
  }

  const qa: Station =
    status === "pending_qa"
      ? { label: "QA review", state: "current", note: "Awaiting QA" }
      : closed
        ? { label: "QA review", state: "ended", note: CASE_STATUS_LABELS[status] }
        : { label: "QA review", state: "next", note: "Four-eyes review" };

  return [alert, sar, caseStation, rfi, qa];
}

// Where a SAR stands on the line, from its status, source and the case it opened.
export function sarStations(sar: {
  status: SarStatus;
  source: SarSource;
  alertCount: number;
  caseId: number | null;
  caseOriginAlertId?: number | null;
}): Station[] {
  const plural = sar.alertCount === 1 ? "alert" : "alerts";
  const alert: Station =
    sar.alertCount > 0
      ? { label: "Alert", state: "done", note: `${sar.alertCount} ${plural}` }
      : { label: "Alert", state: "off", note: SAR_SOURCE_LABELS[sar.source] };

  if (sar.status === "discarded") {
    return [
      alert,
      { label: "SAR", state: "ended", note: SAR_STATUS_LABELS.discarded },
      { label: "Case", state: "off" },
      { label: "RFI", state: "off" },
      { label: "QA review", state: "off" },
    ];
  }

  const opened = sar.status === "opened";
  return [
    alert,
    { label: "SAR", state: opened ? "done" : "current", note: SAR_STATUS_LABELS[sar.status] },
    {
      label: "Case",
      state: opened ? "current" : "next",
      note: sar.caseId ? caseReference(sar.caseId, sar.caseOriginAlertId) : undefined,
    },
    { label: "RFI", state: "next" },
    { label: "QA review", state: "next" },
  ];
}
