"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

const chartConfig = {
  leads: { label: "Received", color: "#1212C8" },
  won: { label: "Won", color: "#059669" },
  lost: { label: "Lost", color: "#e11d48" },
} satisfies ChartConfig;

export function OwnerReportTrend({
  data,
}: {
  data: {
    date: string;
    leads: number;
    open: number;
    won: number;
    lost: number;
  }[];
}) {
  if (!data.length) {
    return (
      <div className="flex h-[260px] items-center justify-center text-xs text-neutral-500">
        No leads match these filters.
      </div>
    );
  }

  return (
    <ChartContainer config={chartConfig} className="h-[260px] w-full">
      <LineChart data={data} margin={{ left: -18, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} stroke="#E5EBFA" />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={10}
          tickFormatter={(value: string) => value.slice(5)}
        />
        <YAxis
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          width={36}
        />
        <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
        <Line
          type="monotone"
          dataKey="leads"
          stroke="var(--color-leads)"
          strokeWidth={2.5}
          dot={false}
        />
        <Line
          type="monotone"
          dataKey="won"
          stroke="var(--color-won)"
          strokeWidth={2.5}
          dot={false}
        />
        <Line
          type="monotone"
          dataKey="lost"
          stroke="var(--color-lost)"
          strokeWidth={2.5}
          dot={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
