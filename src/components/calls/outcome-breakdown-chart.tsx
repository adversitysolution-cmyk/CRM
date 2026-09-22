"use client"

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { OUTCOME_LABEL } from "@/lib/lead-stage"

const chartConfig = {
  count: { label: "Calls", color: "#171717" },
} satisfies ChartConfig

export function OutcomeBreakdownChart({ data }: { data: { outcome: string; count: number }[] }) {
  const chartData = data.map((d) => ({ label: OUTCOME_LABEL[d.outcome] ?? d.outcome, count: d.count }))

  return (
    <ChartContainer config={chartConfig} className="h-[260px] w-full">
      <BarChart data={chartData} layout="vertical" margin={{ left: 8 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="label"
          tickLine={false}
          axisLine={false}
          width={110}
          tick={{ fontSize: 11 }}
        />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="count" fill="var(--color-count)" radius={4} />
      </BarChart>
    </ChartContainer>
  )
}
