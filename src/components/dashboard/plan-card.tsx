import Link from "next/link"
import { ArrowRight, CalendarClock, CheckCircle2, CircleAlert, ShieldCheck } from "lucide-react"
import type { Plan, SubscriptionStatus } from "@prisma/client"
import { PLAN_LABEL } from "@/lib/plan"
import { formatINR } from "@/lib/currency"
import type { AttentionItem } from "@/lib/queries/attention"

const DAY = 86_400_000

/** Whole days between two instants, rounded up so "today" still shows 1 day left. */
export function daysLeft(endsAt: Date | null, now = Date.now()): number | null {
  return endsAt ? Math.ceil((endsAt.getTime() - now) / DAY) : null
}

function periodLabel(startedAt: Date | null, endsAt: Date | null) {
  if (!startedAt || !endsAt) return "Not set"
  const days = Math.round((endsAt.getTime() - startedAt.getTime()) / DAY)
  if (days >= 360) return "1 year"
  if (days >= 80) return `${Math.round(days / 30)} months`
  if (days >= 28) return "1 month"
  return `${days} days`
}

/** The plan summary and countdown owners see first. Colour warns as renewal nears. */
export function PlanCard({ plan, status, startedAt, endsAt, amount }: { plan: Plan; status: SubscriptionStatus; startedAt: Date | null; endsAt: Date | null; amount: number | null }) {
  const left = daysLeft(endsAt)
  const total = startedAt && endsAt ? Math.max(1, Math.round((endsAt.getTime() - startedAt.getTime()) / DAY)) : null
  const used = total !== null && left !== null ? Math.min(100, Math.max(0, ((total - left) / total) * 100)) : 0
  const expired = left !== null && left < 0
  const soon = left !== null && left >= 0 && left <= 7
  const tone = status === "SUSPENDED" || expired ? "bad" : status === "PAST_DUE" || soon ? "warn" : "ok"
  const badge = status === "SUSPENDED" ? "Suspended" : expired ? "Expired" : status === "PAST_DUE" ? "Payment due" : "Active"
  const bar = tone === "bad" ? "bg-red-500" : tone === "warn" ? "bg-amber-500" : "bg-brand"
  const badgeStyle = tone === "bad" ? "bg-red-50 text-red-700" : tone === "warn" ? "bg-amber-50 text-amber-800" : "bg-brand-100 text-brand-700"
  return (
    <section aria-label="Your plan" className="rounded-3xl border border-border bg-white p-6 shadow-[0_1px_2px_rgba(18,18,200,0.05)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Your plan</p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground">{PLAN_LABEL[plan]} plan</h2>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${badgeStyle}`}>
          {tone === "ok" ? <CheckCircle2 className="size-3.5" /> : <CircleAlert className="size-3.5" />}
          {badge}
        </span>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        <div><dt className="text-xs text-muted-foreground">Billing period</dt><dd className="mt-1 text-lg font-bold text-foreground">{periodLabel(startedAt, endsAt)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Amount</dt><dd className="mt-1 text-lg font-bold text-foreground">{amount !== null ? formatINR(amount, { maximumFractionDigits: 0 }) : "—"}</dd></div>
        <div><dt className="text-xs text-muted-foreground">{expired ? "Expired on" : "Renews on"}</dt><dd className="mt-1 text-lg font-bold text-foreground">{endsAt ? endsAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Time left</dt><dd className={`mt-1 text-lg font-bold ${tone === "bad" ? "text-red-700" : tone === "warn" ? "text-amber-700" : "text-foreground"}`}>{left === null ? "—" : expired ? "Expired" : left === 0 ? "Ends today" : `${left} day${left === 1 ? "" : "s"}`}</dd></div>
      </dl>
      {total !== null && (
        <div className="mt-5" role="progressbar" aria-label="Plan period used" aria-valuenow={Math.round(used)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-2 overflow-hidden rounded-full bg-brand-100"><div className={`h-full rounded-full ${bar} transition-[width] duration-500`} style={{ width: `${used}%` }} /></div>
        </div>
      )}
      {(soon || expired || status !== "ACTIVE") && (
        <p className={`mt-4 flex items-center gap-2 text-sm ${tone === "bad" ? "text-red-700" : "text-amber-800"}`}><CalendarClock className="size-4 shrink-0" />{expired || status === "SUSPENDED" ? "Renew to keep your workspace running." : "Renew soon to avoid interruption."}</p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <Link href="/dashboard/billing" className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand px-4 text-sm font-semibold text-brand transition-colors hover:bg-brand-50"><ShieldCheck className="size-4" />Billing and payments</Link>
        <Link href="/dashboard/billing" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">Request more capacity<ArrowRight className="size-3.5" /></Link>
      </div>
    </section>
  )
}

export function AttentionCard({ items }: { items: AttentionItem[] }) {
  return (
    <section aria-label="Needs attention" className="flex flex-col rounded-3xl border border-border bg-white p-6 shadow-[0_1px_2px_rgba(18,18,200,0.05)]">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Needs attention</p>
      {items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center">
          <CheckCircle2 className="size-8 text-brand" />
          <p className="text-lg font-bold text-foreground">All good</p>
          <p className="max-w-[16rem] text-sm text-muted-foreground">Leads, follow-ups and journeys need no action right now.</p>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((item) => (
            <li key={item.label}>
              <Link href={item.href} className="flex items-center gap-3 rounded-2xl border border-border p-3 transition-colors hover:border-brand-200 hover:bg-brand-50">
                <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold ${item.tone === "bad" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>{item.count}</span>
                <span className="flex-1 text-sm font-medium text-foreground">{item.label}</span>
                <ArrowRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
