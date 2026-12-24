"use client";

import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { formatINR } from "@/lib/format";
import type { SetupItem } from "@/lib/types";

export const SETUP_COLORS = [
  "#0B4F9C",
  "#D4A017",
  "#178A50",
  "#E07A1F",
  "#C93B3B",
];

export function InvestmentDonut({
  items,
  total,
}: {
  items: SetupItem[];
  total: number;
}) {
  if (total <= 0) {
    return (
      <div className="donut-empty">
        Enter a setup cost to see how it breaks down.
      </div>
    );
  }

  const data = items.map((item) => ({
    name: item.label,
    value: item.pct,
  }));

  return (
    <div className="donut-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="68%"
            outerRadius="96%"
            paddingAngle={2}
            startAngle={90}
            endAngle={-270}
            stroke="#ffffff"
            strokeWidth={2}
            isAnimationActive
            animationDuration={500}
          >
            {data.map((entry, index) => (
              <Cell
                key={entry.name}
                fill={SETUP_COLORS[index % SETUP_COLORS.length]}
              />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="donut-center">
        <span>Total setup</span>
        <strong>{formatINR(total)}</strong>
      </div>
    </div>
  );
}
