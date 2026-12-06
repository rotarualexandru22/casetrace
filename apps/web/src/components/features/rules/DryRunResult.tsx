import type { DryRunResult as Result } from "@casetrace/shared";
import { Table, Td, Th } from "@/components/ui/Table";
import { formatDate } from "@/lib/format";
import { figureChange, figureText, FIGURE_ROWS, PRECISION_NOTE } from "./labels";

// The figures of the parameters in use beside the proposed ones, with the change between them.
export function DryRunResult({ result, version }: { result: Result; version: number }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="max-w-[70ch] text-ink-secondary">
        Backtest from {formatDate(result.windowStart)} to {formatDate(result.windowEnd)} (UTC)
        against the synthetic labels, in {(result.durationMs / 1000).toFixed(1)} s. Nothing was
        written.
      </p>
      <Table className="max-w-3xl">
        <caption className="sr-only">Dry run: parameters in use and proposed</caption>
        <thead>
          <tr>
            <Th>Figure</Th>
            <Th className="text-right">In use (v{version})</Th>
            <Th className="text-right">Proposed</Th>
            <Th className="text-right">Change</Th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {FIGURE_ROWS.map((row) => (
            <tr key={row.key}>
              <Td>
                {row.label}
                {row.hint && <span className="ml-2 text-xs text-ink-secondary">{row.hint}</span>}
              </Td>
              <Td className="text-right">{figureText(result.current, row.key)}</Td>
              <Td className="text-right font-semibold">{figureText(result.proposed, row.key)}</Td>
              <Td className="text-right">
                {figureChange(result.current, result.proposed, row.key)}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="max-w-[70ch] text-xs text-ink-secondary">{PRECISION_NOTE}</p>
    </div>
  );
}
