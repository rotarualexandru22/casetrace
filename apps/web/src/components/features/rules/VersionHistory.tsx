import type { RuleDetail } from "@casetrace/shared";
import { Table, Td, Th } from "@/components/ui/Table";
import { formatDateTime } from "@/lib/format";
import { changedParams } from "@/lib/rule-form";

// Every saved version, newest first, with what changed from the one before.
export function VersionHistory({ rule }: { rule: RuleDetail }) {
  return (
    <Table>
      <caption className="sr-only">Version history</caption>
      <thead>
        <tr>
          <Th className="text-right">Version</Th>
          <Th>Saved (UTC)</Th>
          <Th>By</Th>
          <Th>Reason</Th>
          <Th>Changes</Th>
        </tr>
      </thead>
      <tbody>
        {rule.versions.map((entry, index) => {
          const previous = rule.versions[index + 1];
          const changes = previous ? changedParams(rule.fields, previous.params, entry.params) : [];
          return (
            <tr key={entry.version} className="align-top">
              <Td className="text-right tabular-nums">v{entry.version}</Td>
              <Td className="whitespace-nowrap tabular-nums">{formatDateTime(entry.createdAt)}</Td>
              <Td className="whitespace-nowrap">{entry.changedByName ?? "System"}</Td>
              <Td className="max-w-[40ch]">{entry.reason}</Td>
              <Td>
                {previous ? (
                  <ul>
                    {changes.map((change) => (
                      <li key={change.title}>
                        {change.title}: {change.from} → {change.to}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-ink-secondary">First recorded version</span>
                )}
              </Td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
