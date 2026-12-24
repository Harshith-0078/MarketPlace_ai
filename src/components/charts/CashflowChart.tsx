"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatINR, formatINRFull } from "@/lib/format";
import type { CashflowPoint, Scenario } from "@/lib/types";

const SERIES: { key: Scenario["key"]; label: string; color: string }[] = [
  { key: "optimistic", label: "Optimistic ×1.3", color: "#178A50" },
  { key: "base", label: "Base case ×1.0", color: "#0B4F9C" },
  { key: "conservative", label: "Conservative ×0.7", color: "#E07A1F" },
];

interface TooltipEntry {
  dataKey?: string | number;
  value?: number;
}

function CashflowTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const monthPoint = payload[0] as unknown as { payload?: CashflowPoint };
  const point = monthPoint.payload;
  if (!point) return null;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">
        {point.month === 0 ? "Start (month 0)" : `After month ${point.month}`}
      </div>
      {SERIES.map((series) => (
        <div className="chart-tooltip-row" key={series.key}>
          <span>
            <span
              className="chart-tooltip-dot"
              style={{ background: series.color }}
            />
            {series.label}
          </span>
          <strong>{formatINRFull(point[series.key])}</strong>
        </div>
      ))}
      <div className="chart-tooltip-foot">{String(label)} · cumulative cash position</div>
    </div>
  );
}

export function CashflowChart({ data }: { data: CashflowPoint[] }) {
  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 12, right: 14, left: 0, bottom: 0 }}
        >
          <CartesianGrid stroke="#e8eef6" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "#7c889b" }}
            interval={1}
            tickMargin={8}
          />
          <YAxis
            tickFormatter={(value) => formatINR(Number(value))}
            tickLine={false}
            axisLine={false}
            width={58}
            tick={{ fontSize: 11, fill: "#7c889b" }}
          />
          <ReferenceLine y={0} stroke="#9fb0c6" strokeDasharray="4 4" />
          <Tooltip
            content={<CashflowTooltip />}
            cursor={{ stroke: "#cfdae8", strokeDasharray: "4 4" }}
          />
          {SERIES.map((series) => (
            <Line
              key={series.key}
              type="monotone"
              dataKey={series.key}
              name={series.label}
              stroke={series.color}
              strokeWidth={series.key === "base" ? 3 : 2}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }}
              isAnimationActive
              animationDuration={500}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export const CASHFLOW_SERIES = SERIES;
