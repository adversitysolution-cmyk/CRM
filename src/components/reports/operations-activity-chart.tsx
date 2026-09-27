"use client";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
const config = {
  calls: { label: "Calls", color: "#171717" },
  moves: { label: "Stage moves", color: "#10b981" },
} satisfies ChartConfig;
export function OperationsActivityChart({
  data,
}: {
  data: { date: string; calls: number; moves: number }[];
}) {
  if (!data.length)
    return (
      <div className="flex h-56 items-center justify-center text-xs text-neutral-500">
        No activity in this period.
      </div>
    );
  return (
    <ChartContainer config={config} className="h-56 w-full">
      <BarChart data={data}>
        <CartesianGrid vertical={false} stroke="#ECE9E2" />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickFormatter={(value: string) => value.slice(5)}
        />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="calls" fill="var(--color-calls)" radius={[4, 4, 0, 0]} />
        <Bar dataKey="moves" fill="var(--color-moves)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartContainer>
  );
}
