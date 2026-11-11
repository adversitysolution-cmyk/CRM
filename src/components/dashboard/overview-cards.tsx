import Link from "next/link"
import { ArrowUpRight, FileText, Megaphone, Users, Video, Workflow, Kanban } from "lucide-react"
import { formatINR } from "@/lib/currency"
import type { DashboardSummary } from "@/lib/queries/dashboard"

const money = (amount: number) => formatINR(amount, { maximumFractionDigits: 0 })

type Stat = { label: string; value: string | number }

function Card({ href, icon: Icon, title, hint, value, valueLabel, stats }: { href: string; icon: typeof Users; title: string; hint: string; value: string | number; valueLabel: string; stats: Stat[] }) {
  return (
    <Link href={href} className="group flex flex-col rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs transition-[border-color,box-shadow] hover:border-brand-200 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-brand">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand"><Icon className="size-5" /></span>
          <div>
            <h3 className="text-sm font-bold text-foreground">{title}</h3>
            <p className="text-xs text-neutral-500">{hint}</p>
          </div>
        </div>
        <ArrowUpRight className="size-4 text-neutral-300 transition-colors group-hover:text-brand" />
      </div>
      <div className="mt-5">
        <p className="text-3xl font-extrabold tabular-nums tracking-tight text-foreground">{value}</p>
        <p className="mt-0.5 text-xs font-medium text-neutral-500">{valueLabel}</p>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[#EDF1FB] pt-4">
        {stats.map((stat) => (
          <div key={stat.label}>
            <dd className="text-sm font-bold tabular-nums text-foreground">{stat.value}</dd>
            <dt className="text-[11px] text-neutral-500">{stat.label}</dt>
          </div>
        ))}
      </dl>
    </Link>
  )
}

/** One card per area of the product, in the same order as the sidebar. */
export function OverviewCards({ summary }: { summary: DashboardSummary }) {
  const { leads, pipeline, campaigns, journeys, forms, meetings } = summary
  const openRate = campaigns.sent30 ? `${Math.min(100, Math.round((campaigns.opened30 / campaigns.sent30) * 100))}%` : "—"
  return (
    <section aria-label="Overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <Card href="/dashboard/leads" icon={Users} title="Leads" hint="Everyone who reached out" value={leads.total} valueLabel="Total leads"
        stats={[{ label: "New today", value: leads.today }, { label: "Last 7 days", value: leads.last7 }]} />
      <Card href="/dashboard/pipelines" icon={Kanban} title="Pipeline" hint="Deals in progress" value={money(pipeline.openValue)} valueLabel={`Open value · ${pipeline.openCount} open ${pipeline.openCount === 1 ? "lead" : "leads"}`}
        stats={[{ label: "Won", value: pipeline.wonCount }, { label: "Won value", value: money(pipeline.wonValue) }]} />
      <Card href="/dashboard/campaigns" icon={Megaphone} title="Campaigns" hint="Email to many people" value={campaigns.sent30} valueLabel="Emails sent, last 30 days"
        stats={[{ label: "Opened", value: openRate }, { label: "Scheduled", value: campaigns.scheduled }]} />
      <Card href="/dashboard/journeys" icon={Workflow} title="Journeys" hint="Automatic follow-ups" value={journeys.inProgress} valueLabel="Leads in progress"
        stats={[{ label: "Live journeys", value: journeys.live }, { label: "Need a retry", value: journeys.needRetry }]} />
      <Card href="/dashboard/forms" icon={FileText} title="Forms" hint="Collect enquiries" value={forms.submissions7} valueLabel="Responses, last 7 days"
        stats={[{ label: "Published", value: forms.published }, { label: "Unassigned leads", value: leads.unassigned }]} />
      <Card href="/dashboard/conversations/meetings" icon={Video} title="Meetings" hint="Booked calls" value={meetings.today} valueLabel="Meetings today"
        stats={[{ label: "Next 7 days", value: meetings.next7 }, { label: "Next 30 days", value: meetings.next30 }]} />
    </section>
  )
}
