import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requireOrg } from "@/lib/auth"
import { formatINR } from "@/lib/currency"
import { percentOf } from "@/lib/insights"
import { getInsights } from "@/lib/queries/insights"
import { addDays, formatDateInZone } from "@/lib/timezone"
import { InsightsRange } from "@/components/dashboard/insights-range"
import { DemandTable, LeadSourcesTable, OffersTable, SourceIncomeTable, TopProductsTable } from "@/components/dashboard/insights-tables"
import { TrendChart } from "@/components/dashboard/trend-chart"

export const metadata: Metadata = { title: "Sales and stock" }

const money = (amount: number) => formatINR(amount, { maximumFractionDigits: 0 })
const compact = (amount: number) => `₹${new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(Math.round(amount))}`
const validDay = (value: unknown, fallback: string) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback)

function Card({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs">
      <p className="text-2xl font-extrabold tabular-nums tracking-tight text-foreground">{value}</p>
      <p className="mt-0.5 text-xs font-semibold text-neutral-600">{label}</p>
      {note && <p className="mt-0.5 text-[11px] text-neutral-400">{note}</p>}
    </div>
  )
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
      <div>
        <h2 className="text-sm font-bold text-foreground">{title}</h2>
        {hint && <p className="text-[11px] text-neutral-500">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

export default async function InsightsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const params = await searchParams
  const today = formatDateInZone(new Date(), organization.timezone)
  let from = validDay(params.from, addDays(today, -29))
  let to = validDay(params.to, today)
  if (from > to) [from, to] = [to, from]
  // A very long range would only slow the page down.
  if (from < addDays(to, -365)) from = addDays(to, -365)
  const data = await getInsights(organization, from, to)
  const s = data.summary
  const labelEvery = Math.max(1, Math.ceil(data.daily.length / 8))
  const plural = organization.productLabelPlural.toLowerCase()

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Sales and stock</h1>
          <p className="mt-1 text-xs text-neutral-600 sm:text-sm">Money, demand and stock in one place. Money and activity follow the dates you choose; demand and stock are how things stand right now.</p>
        </div>
        <InsightsRange from={from} to={to} today={today} />
      </header>
      {data.truncated && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">There is a lot of data in this range, so some figures cover only the most recent part. Choose fewer days for exact numbers.</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card label="Income" value={money(s.revenue)} note={s.unpriced ? `${s.unpriced} sale${s.unpriced === 1 ? "" : "s"} had no price` : undefined} />
        <Card label="Profit" value={money(s.profit)} note={s.profitIsComplete ? undefined : "Counts only sales with a cost set"} />
        <Card label="Units sold" value={s.units.toLocaleString("en-IN")} />
        <Card label="From customers in LeadHub" value={money(s.crmRevenue)} note={s.revenue > 0 ? `${percentOf(s.crmRevenue, s.revenue)}% of income` : undefined} />
        <Card label="Days from lead to sale" value={data.averageDaysToBuy === null ? "—" : data.averageDaysToBuy < 1 ? "Under 1" : data.averageDaysToBuy.toFixed(1)} note="Average, customers in LeadHub" />
      </div>

      <Section title="Income by day" hint={`${from} to ${to}`}>
        {s.revenue === 0 ? <p className="text-xs text-neutral-500">No sales with a price in these dates. Record a sale from a product page to see it here.</p> : <TrendChart id="income" labelEvery={labelEvery} formatValue={compact} series={[{ name: "income", color: "#1212C8", area: true, points: data.daily.map((day) => ({ label: day.date.slice(5), value: Math.round(day.income) })) }]} />}
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={`Best selling ${plural}`} hint="By income in these dates">
          <TopProductsTable rows={data.topProducts} />
        </Section>
        <Section title="Income by where the customer came from" hint="Only customers who are in LeadHub">
          <SourceIncomeTable rows={data.bySource} />
          <p className="text-[11px] text-neutral-500">Everyone else (walk-ins, bulk orders): {money(s.otherRevenue)}.</p>
        </Section>
      </div>

      <Section title="Demand right now" hint="Who asked about what, and who cannot buy it today. Not tied to the dates above.">
        <DemandTable rows={data.demand} />
      </Section>

      <Section title="Stock on the shelves" hint="Active products only">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card label="Units in stock" value={data.stock.units.toLocaleString("en-IN")} />
          <Card label="Worth at cost" value={money(data.stock.atCost)} note={data.stock.withoutCost ? `${data.stock.withoutCost} version${data.stock.withoutCost === 1 ? "" : "s"} have no cost set` : undefined} />
          <Card label="Worth at selling price" value={money(data.stock.atPrice)} />
          <Link href="/dashboard/products/low-stock" className="rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs transition-colors hover:border-brand/40">
            <p className="text-2xl font-extrabold tabular-nums tracking-tight"><span className="text-red-700">{data.stock.out}</span> <span className="text-neutral-300">/</span> <span className="text-amber-700">{data.stock.low}</span></p>
            <p className="mt-0.5 text-xs font-semibold text-neutral-600">Sold out / running low</p>
            <p className="mt-0.5 text-[11px] text-brand">See the list</p>
          </Link>
        </div>
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Stock alerts" hint="In these dates">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card label="Alerts opened" value={String(data.alerts.created)} />
            <Card label="People told" value={String(data.alerts.told)} />
            <Card label="Opened the link" value={String(data.alerts.opened)} note={data.alerts.told ? `${percentOf(data.alerts.opened, data.alerts.told)}%` : undefined} />
            <Card label="Went on to buy" value={String(data.alerts.bought)} note={data.alerts.told ? `${percentOf(data.alerts.bought, data.alerts.told)}%` : undefined} />
          </div>
        </Section>
        <Section title="Offers" hint="In these dates">
          <div className="grid grid-cols-2 gap-3">
            <Card label="Codes given" value={String(data.offers.given)} />
            <Card label="Times used" value={String(data.offers.used)} />
          </div>
          <OffersTable rows={data.offers.rows} />
        </Section>
      </div>

      <Section title="New leads by source" hint="In these dates, including customers added by hand and imported">
        <LeadSourcesTable rows={data.leadsBySource} />
      </Section>
    </div>
  )
}
