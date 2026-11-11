import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Plus, Radio } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { getSetupStatus } from "@/lib/setup-status";
import { GetStarted } from "@/components/setup/get-started";
import { getLeadsPerDay, getRecentLeads } from "@/lib/queries/stats";
import { getCalendarEvents, getDashboardSummary } from "@/lib/queries/dashboard";
import { waitingNoticeHiddenToday } from "@/lib/waiting-notice";
import { getWaitingBySource } from "@/lib/queries/waiting-leads";
import { WaitingLeadsCard } from "@/components/dashboard/waiting-leads-card";
import { CalendarCard } from "@/components/dashboard/calendar-card";
import { OverviewCards } from "@/components/dashboard/overview-cards";
import { Button } from "@/components/ui/button";
import { LeadsChart } from "@/components/leads-chart";
import { formatInZone } from "@/lib/timezone";
import { getWorkerDashboard, type WorkerDashboardPeriod } from "@/lib/queries/worker-dashboard";
import { WorkerDashboardView } from "@/components/dashboard/worker-dashboard-view";
import { AutoRefresh } from "@/components/leads/auto-refresh";
import { AttentionCard, PlanCard } from "@/components/dashboard/plan-card";
import { getAttentionItems } from "@/lib/queries/attention";
import { getOverviewSales } from "@/lib/queries/insights";
import { formatINR } from "@/lib/currency";
import { entitlementsOf } from "@/lib/plan-service";

export const metadata: Metadata = { title: "Overview" };

export default async function DashboardOverviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { organization, membership, user } = await requireOrg();
  if (membership.role === "TELECALLER" || membership.role === "MEMBER") {
    const params = await searchParams;
    const requested = typeof params.period === "string" ? params.period : "month";
    const period: WorkerDashboardPeriod = requested === "today" || requested === "7d" ? requested : "month";
    const data = await getWorkerDashboard(
      organization.id,
      membership.userId,
      organization.timezone,
      period,
      { role: membership.role, membershipId: membership.id },
    );
    // The calendar is only for people who can host meetings (switched on in My team); otherwise there is nothing to show.
    const calendar = membership.canHostMeetings
      ? await getCalendarEvents(organization.id, organization.timezone, user.id, { campaigns: false })
      : null;
    return (
      <>
        <AutoRefresh intervalMs={20_000} />
        <WorkerDashboardView
          calendar={calendar}
          data={data}
          name={user.name}
          role={membership.role}
          title={membership.title}
          timezone={organization.timezone}
        />
      </>
    );
  }

  const isOwner = membership.role === "OWNER";
  // Everything is requested at once: each round trip to the database costs time.
  const [summary, calendar, attention, chartData, recentLeads, waiting, sales] = await Promise.all([
    getDashboardSummary(organization.id, organization.timezone, user.id),
    getCalendarEvents(organization.id, organization.timezone, user.id),
    getAttentionItems(organization.id),
    getLeadsPerDay(organization.id, organization.timezone),
    getRecentLeads(organization.id, 6),
    getWaitingBySource(organization.id),
    getOverviewSales(organization),
  ]);
  const setup = membership.role === "OWNER" || membership.role === "ADMIN" ? (await getSetupStatus(organization)).status : null;
  const firstName = user.name?.trim().split(/\s+/)[0] || "there";
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: organization.timezone, hour: "numeric", hour12: false }).format(new Date())) % 24;
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const gettingStarted = summary.sources === 0 || summary.leads.total === 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <AutoRefresh intervalMs={30_000} />
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">{greeting}, {firstName}</h1>
          <p className="mt-1 text-sm text-neutral-600">Here is what is happening in {organization.name}.</p>
        </div>
        <Button asChild className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-sm hover:bg-brand-700">
          <Link href="/dashboard/sources/new"><Plus className="mr-1.5 size-3.5" />Add lead source</Link>
        </Button>
      </header>
      {setup && !setup.complete && <GetStarted status={setup} compact />}

      {gettingStarted && (
        <section aria-label="Get started" className="flex flex-col gap-4 rounded-2xl border border-brand-200 bg-brand-50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand"><Radio className="size-5" /></span>
            <div>
              <p className="text-sm font-bold text-foreground">{summary.sources === 0 ? "Connect your first lead source" : "Waiting for your first lead"}</p>
              <p className="mt-0.5 text-xs text-neutral-600">{summary.sources === 0 ? "Add a form, webhook or ad account and leads will appear here as they arrive." : "Your source is connected. Send a test enquiry to see it land."}</p>
            </div>
          </div>
          <Button asChild variant="outline" className="rounded-xl border-brand-200 bg-white text-xs font-semibold text-brand hover:bg-white">
            <Link href={summary.sources === 0 ? "/dashboard/sources/new" : "/dashboard/sources"}>{summary.sources === 0 ? "Connect a source" : "View sources"}<ArrowRight className="ml-1.5 size-3.5" /></Link>
          </Button>
        </section>
      )}

      <WaitingLeadsCard total={waiting.total} sources={waiting.sources} hidden={await waitingNoticeHiddenToday(user.id, organization.timezone)} />

      <CalendarCard events={calendar.events} todayKey={calendar.todayKey} />

      <OverviewCards summary={summary} />

      {sales.products > 0 && (
        <Link href="/dashboard/insights" className="flex flex-col gap-1 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs transition-colors hover:border-brand/40 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Sales this month</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums tracking-tight text-foreground">{formatINR(sales.income, { maximumFractionDigits: 0 })} <span className="text-sm font-semibold text-neutral-500">from {sales.units} {sales.units === 1 ? "unit" : "units"}</span></p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand">See sales, demand and stock <ArrowRight className="size-3.5" /></span>
        </Link>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        {isOwner && (
          <div className="lg:col-span-3">
            <PlanCard
              planName={entitlementsOf(organization).planName}
              status={organization.subscriptionStatus}
              startedAt={organization.subscriptionStartedAt}
              endsAt={organization.subscriptionEndsAt}
              amount={organization.subscriptionAmount ? Number(organization.subscriptionAmount) : null}
            />
          </div>
        )}
        <div className={isOwner ? "lg:col-span-2" : "lg:col-span-5"}><AttentionCard items={attention} /></div>
      </div>

      {summary.leads.total > 0 && (
        <div className="grid gap-4 lg:grid-cols-5">
          <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs lg:col-span-3">
            <h2 className="text-base font-bold text-foreground">New leads per day</h2>
            <p className="mb-3 text-xs text-neutral-500">The last 14 days</p>
            <LeadsChart data={chartData} />
          </div>
          <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs lg:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-foreground">Latest leads</h2>
                <p className="text-xs text-neutral-500">Just arrived</p>
              </div>
              <Link href="/dashboard/leads" className="text-xs font-semibold text-brand hover:underline">View all</Link>
            </div>
            <ul className="divide-y divide-[#EDF1FB]">
              {recentLeads.map((lead) => (
                <li key={lead.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{lead.name ?? lead.email ?? "New lead"}</p>
                    <p className="truncate text-xs text-neutral-500">{lead.sourceName}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-neutral-400">{formatInZone(lead.receivedAt, organization.timezone).slice(0, 10)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
