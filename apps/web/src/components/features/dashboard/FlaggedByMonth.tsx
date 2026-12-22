"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MONTH_NAMES } from "@/lib/date-input";
import { ChartTooltip } from "./ChartTooltip";
import { INK } from "./chart-colours";

interface Point {
  month: string;
  alerts: number;
}

const shortMonth = (month: string) => MONTH_NAMES[Number(month.slice(5, 7)) - 1]!.slice(0, 3);
const longMonth = (month: string) =>
  `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

// Alerts by the month their flagged activity ended: one series, the busiest month named, the average ruled.
export function FlaggedByMonth({ months }: { months: Point[] }) {
  const total = months.reduce((sum, point) => sum + point.alerts, 0);
  const average = months.length ? total / months.length : 0;
  const peak = Math.max(0, ...months.map((point) => point.alerts));

  return (
    <div className="flex flex-col gap-2">
      <div className="h-56 w-full">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 640, height: 224 }}
        >
          <BarChart data={months} margin={{ top: 20, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid vertical={false} stroke={INK.grid} />
            <XAxis
              dataKey="month"
              tickFormatter={shortMonth}
              tickLine={false}
              axisLine={{ stroke: INK.grid }}
              tick={{ fill: INK.axis, fontSize: 11 }}
              // Labels that would touch are skipped on narrow screens; the tooltip names every month.
              interval="preserveStartEnd"
              minTickGap={6}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fill: INK.axis, fontSize: 11 }}
              width={40}
              domain={[0, (max: number) => Math.ceil((max + 1) / 10) * 10]}
              tickCount={4}
            />
            <Tooltip
              cursor={{ fill: INK.band }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <ChartTooltip
                    title={longMonth(String(label))}
                    rows={[
                      {
                        key: "alerts",
                        label: "Alerts",
                        value: payload[0]?.value,
                        swatch: INK.data,
                      },
                    ]}
                  />
                ) : null
              }
            />
            <ReferenceLine
              y={average}
              stroke={INK.axis}
              strokeWidth={1.5}
              strokeDasharray="6 4"
              label={{
                value: `Average ${Math.round(average)}`,
                position: "insideBottomLeft",
                fill: INK.axis,
                fontSize: 11,
              }}
            />
            <Bar
              dataKey="alerts"
              fill={INK.data}
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            >
              {/* Only the busiest month carries its figure; the axis and tooltip carry the rest. */}
              <LabelList
                dataKey="alerts"
                position="top"
                fill="var(--ink)"
                fontSize={11}
                fontWeight={700}
                formatter={(value) => (Number(value) === peak ? value : "")}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Alerts by month of flagged activity</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Alerts</th>
          </tr>
        </thead>
        <tbody>
          {months.map((point) => (
            <tr key={point.month}>
              <th scope="row">{longMonth(point.month)}</th>
              <td>{point.alerts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
