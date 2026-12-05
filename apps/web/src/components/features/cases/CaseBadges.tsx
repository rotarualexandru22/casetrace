import type { CasePriority, RfiStage } from "@casetrace/shared";
import { Badge } from "@/components/ui/Badge";
import { PRIORITY_LABELS, RFI_STAGE_LABELS, slaState } from "./labels";

const PRIORITY_TONES = { high: "red", medium: "ochre", low: "neutral" } as const;

export function PriorityBadge({ priority }: { priority: CasePriority }) {
  return <Badge tone={PRIORITY_TONES[priority]}>{PRIORITY_LABELS[priority]} priority</Badge>;
}

// `now` is when the data was fetched, so rendering stays pure.
export function SlaBadge({ item, now }: { item: Parameters<typeof slaState>[0]; now: number }) {
  const sla = slaState(item, now);
  return <Badge tone={sla.tone}>{sla.text}</Badge>;
}

export function RfiBadge({ stage }: { stage: RfiStage }) {
  const tone = stage === "decision_due" ? "red" : stage === "waiting" ? "neutral" : "ochre";
  return <Badge tone={tone}>{RFI_STAGE_LABELS[stage]}</Badge>;
}
