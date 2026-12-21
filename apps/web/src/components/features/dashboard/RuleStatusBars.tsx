"use client";

import { type AlertStatus, type RuleAlertFigures } from "@casetrace/shared";
import {
  Bar,
  BarChart,
  Rectangle,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
} from "recharts";
import { AlertStatusMark } from "@/components/features/alerts/AlertStatusMark";
import { STATUS_LABELS, TYPOLOGY_LABELS } from "@/components/features/alerts/labels";
import { ChartTooltip } from "./ChartTooltip";
import { INK, STATUS_INK } from "./chart-colours";

// Blue sits between green and red so the two never touch: they blur together for red-green colour blindness.
const STACK: readonly AlertStatus[] = ["open", "closed_false_positive", "in_review", "escalated"];

const KEYS: Record<AlertStatus, keyof RuleAlertFigures> = {
  open: "open",
  in_review: "inReview",
  closed_false_positive: "clearedFalsePositive",
  escalated: "escalated",
};

// The last state with alerts closes the row, so its end carries the bar's rounded tip.
function lastState(row: RuleAlertFigures): AlertStatus | undefined {
  return [...STACK].reverse().find((status) => Number(row[KEYS[status]]) > 0);
}

// Alerts per rule, largest first, each bar split by review state in the review marks' own inks.
export function RuleStatusBars({ rows }: { rows: RuleAlertFigures[] }) {
  const data = [...rows]
    .sort((a, b) => b.total - a.total)
    .map((row) => ({ ...row, label: TYPOLOGY_LABELS[row.typology] }));

  return (
    <div className="flex flex-col gap-3">
      <ul
        aria-label="Review states"
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-secondary"
      >
        {STACK.map((status) => (
          <li key={status}>
            <AlertStatusMark status={status} showLabel />
          </li>
        ))}
      </ul>
      <div className="w-full" style={{ height: data.length * 36 + 8 }}>
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 640, height: 260 }}
        >
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="label"
              width={140}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--ink)", fontSize: 12 }}
            />
            <YAxis
              yAxisId="totals"
              orientation="right"
              type="category"
              dataKey="total"
              width={40}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--ink)", fontSize: 12, fontWeight: 700 }}
            />
            <Tooltip
              cursor={{ fill: INK.band }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <ChartTooltip
                    title={String(label)}
                    rows={STACK.map((status) => ({
                      key: status,
                      label: STATUS_LABELS[status],
                      value: Number(payload[0]?.payload[KEYS[status]] ?? 0),
                      swatch: STATUS_INK[status],
                    }))}
                  />
                ) : null
              }
            />
            {STACK.map((status) => (
              <Bar
                key={status}
                dataKey={KEYS[status]}
                stackId="status"
                fill={STATUS_INK[status]}
                // A surface-coloured edge keeps two touching states apart.
                stroke={INK.surface}
                strokeWidth={2}
                barSize={16}
                isAnimationActive={false}
                shape={(props: BarShapeProps) => (
                  <Rectangle
                    {...props}
                    radius={
                      lastState(props.payload as RuleAlertFigures) === status ? [0, 4, 4, 0] : 0
                    }
                  />
                )}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
