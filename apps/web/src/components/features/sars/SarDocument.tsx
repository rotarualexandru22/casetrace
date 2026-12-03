import type { SarDetail } from "@casetrace/shared";
import { alertReference } from "@/lib/format";
import { SECTION_LABELS, SECTION_ORDER } from "./labels";

// A filed SAR as read: its written sections and the alerts behind it.
export function SarDocument({ sar }: { sar: SarDetail }) {
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <dl className="flex flex-col gap-3">
        {SECTION_ORDER.filter((section) => sar.sections[section]).map((section) => (
          <div key={section}>
            <dt className="text-xs font-semibold text-ink-secondary">{SECTION_LABELS[section]}</dt>
            <dd className="max-w-[70ch] whitespace-pre-wrap break-words">
              {sar.sections[section]}
            </dd>
          </div>
        ))}
      </dl>
      {sar.alerts.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-ink-secondary">Linked alerts</p>
          <ul>
            {sar.alerts.map((alert) => (
              <li key={alert.id}>
                <span className="font-mono text-xs font-medium">{alertReference(alert.id)}</span>{" "}
                {alert.rule.name} · score {alert.score}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
