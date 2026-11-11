import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Globe } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { env } from "@/lib/env"
import { getWebsiteStats } from "@/lib/queries/website"
import { formatWait } from "@/lib/lead-reply"
import { TrackingSetup } from "@/components/website/tracking-setup"

export const metadata: Metadata = { title: "Website" }
export const dynamic = "force-dynamic"

function Box({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
      <h2 className="text-sm font-bold text-foreground">{title}</h2>
      {children.length === 0 ? <p className="mt-2 text-xs text-neutral-500">{empty}</p> : <ul className="mt-3 space-y-1.5 text-xs">{children}</ul>}
    </section>
  )
}

const Row = ({ label, count }: { label: string; count: number }) => (
  <li className="flex items-center justify-between gap-3"><span className="min-w-0 truncate text-neutral-700">{label}</span><span className="shrink-0 font-semibold tabular-nums text-foreground">{count.toLocaleString("en-IN")}</span></li>
)

export default async function WebsitePage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const stats = await getWebsiteStats(organization.id)
  const snippet = organization.trackingKey && organization.trackingDomains.length ? `<script async src="${env.APP_URL.replace(/\/$/, "")}/api/track/js?k=${organization.trackingKey}"></script>` : null
  const now = Date.now()
  return (
    <div className="max-w-5xl space-y-6 pb-10">
      <div className="border-b border-[#DDE5F7] pb-5">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500"><Globe className="size-4" /> Reach</div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Website</h1>
        <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">See who visits your website. When a customer you already know comes through a link you sent, or gives their email or phone on your site, their visits appear on their lead, their owner is told, and an inactive lead wakes up.</p>
      </div>

      <TrackingSetup domains={organization.trackingDomains} snippet={snippet} />

      {snippet && (
        <>
          <p className="text-xs font-medium text-neutral-500">{stats.lastViewAt ? `Last visit ${formatWait(now - stats.lastViewAt.getTime())} ago.` : "No visits yet. Once the snippet is on your site, open your website and refresh this page."}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {[["Visitors", stats.visitors], ["Pages viewed", stats.views], ["Customers you know", stats.known]].map(([label, value]) => (
              <div key={label as string} className="rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs"><p className="text-2xl font-extrabold tabular-nums text-foreground">{(value as number).toLocaleString("en-IN")}</p><p className="mt-0.5 text-xs text-neutral-500">{label as string}, last {stats.days} days</p></div>
            ))}
          </div>

          <section className="rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
            <header className="border-b border-[#E5EBFA] px-5 py-4"><h2 className="text-sm font-bold text-foreground">Customers browsing now</h2><p className="mt-0.5 text-xs text-neutral-500">Leads you know who visited in the last 7 days. A good moment to call.</p></header>
            {stats.browsing.length === 0 ? <p className="px-5 py-4 text-xs text-neutral-500">None yet. Send a customer your product page link: when they go on to your website, they show up here.</p> : (
              <ul className="divide-y divide-[#EEF2FC]">
                {stats.browsing.map((row) => (
                  <li key={row.leadId}>
                    <Link href={`/dashboard/calls/${row.leadId}`} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-[#F5F8FF]">
                      <div className="min-w-0"><p className="truncate text-sm font-semibold text-foreground">{row.name}</p><p className="mt-0.5 truncate text-xs text-neutral-500">{row.recent.join(" · ")}{row.owner ? ` · ${row.owner}` : ""}</p></div>
                      <span className="shrink-0 text-[11px] font-semibold text-neutral-600">{formatWait(now - row.lastSeenAt.getTime())} ago</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="grid gap-4 md:grid-cols-3">
            <Box title="Most viewed pages" empty="No pages yet.">{stats.pages.map((page) => <Row key={page.host + page.path} label={page.path} count={page.count} />)}</Box>
            <Box title="Most viewed products" empty="Add each product's website link in the product form so its page can be recognised.">{stats.products.map((product) => <Row key={product.name} label={product.name} count={product.count} />)}</Box>
            <Box title="Where new visitors came from" empty="No new visitors yet.">{stats.sources.map((source) => <Row key={source.source} label={source.source} count={source.count} />)}</Box>
          </div>
        </>
      )}
    </div>
  )
}
