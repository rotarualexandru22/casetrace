"use client";

import { CASE_PRIORITIES, type CaseAgeRow } from "@casetrace/shared";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PRIORITY_LABELS } from "@/components/features/cases/labels";
import { ChartTooltip } from "./ChartTooltip";
import { INK, PRIORITY_INK } from "./chart-colours";
import { AGE_BAND_LABELS } from "./labels";

// Short band names fit the axis at any width; the note under it gives the unit.
const AGE_BAND_TICKS: Record<CaseAgeRow["band"], string> = {
  "0_5": "0–5",
  "6_10": "6–10",
  "11_20": "11–20",
  "21_30": "21–30",
  over_30: "30+",
};

// Open cases by age band, stacked by priority, so old high-priority work stands out first.
export function AgeingColumns({ rows }: { rows: CaseAgeRow[] }) {
  const data = rows.map((row) => ({
    ...row,
    label: AGE_BAND_LABELS[row.band],
    tick: AGE_BAND_TICKS[row.band],
  }));
  // Highest priority sits on the baseline, where it is read most exactly.
  const order = [...CASE_PRIORITIES].reverse();

  return (
    <div className="flex flex-col gap-3">
      <ul
        aria-label="Priorities"
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-secondary"
      >
        {order.map((priority) => (
          <li key={priority} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-sm"
              style={{ background: PRIORITY_INK[priority] }}
            />
            {PRIORITY_LABELS[priority]}
          </li>
        ))}
      </ul>
      <div className="h-48 w-full">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 360, height: 192 }}
        >
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={INK.grid} />
            <XAxis
              dataKey="tick"
              tickLine={false}
              axisLine={{ stroke: INK.grid }}
              tick={{ fill: INK.axis, fontSize: 11 }}
              interval={0}
            />
            <YAxis
              width={24}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fill: INK.axis, fontSize: 11 }}
            />
            <Tooltip
              cursor={{ fill: INK.band }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <ChartTooltip
                    title={String(payload[0]?.payload.label ?? label)}
                    rows={order.map((priority) => ({
                      key: priority,
                      label: PRIORITY_LABELS[priority],
                      value: Number(payload[0]?.payload[priority] ?? 0),
                      swatch: PRIORITY_INK[priority],
                    }))}
                  />
                ) : null
              }
            />
            {order.map((priority, index) => (
              <Bar
                key={priority}
                dataKey={priority}
                stackId="priority"
                fill={PRIORITY_INK[priority]}
                stroke={INK.surface}
                strokeWidth={2}
                maxBarSize={24}
                radius={index === order.length - 1 ? [4, 4, 0, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-center text-xs text-ink-secondary">Days since opening</p>
    </div>
  );
}
