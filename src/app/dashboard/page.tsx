import Link from "next/link";
import type { Metadata } from "next";
import {
  CheckCircle2,
  Radio,
  Users,
  TrendingUp,
  CalendarDays,
  Plus,
  ArrowRight,
} from "lucide-react";
import { requireOrg } from "@/lib/auth";
import {
  getOverviewStats,
  getLeadsPerDay,
  getLeadsBySource,
  getRecentLeads,
} from "@/lib/queries/stats";
import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LeadsChart } from "@/components/leads-chart";
import { formatInZone } from "@/lib/timezone";
import { getWorkerDashboard, type WorkerDashboardPeriod } from "@/lib/queries/worker-dashboard";
import { WorkerDashboardView } from "@/components/dashboard/worker-dashboard-view";
import { AutoRefresh } from "@/components/leads/auto-refresh";

export const metadata: Metadata = { title: "Overview — LeadHub CRM" };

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
    );
    return (
      <>
        <AutoRefresh intervalMs={10_000} />
        <WorkerDashboardView
          data={data}
          name={user.name}
          role={membership.role}
          title={membership.title}
          timezone={organization.timezone}
        />
      </>
    );
  }

  const sources = await getLeadsBySource(organization.id);
  const hasSource = sources.length > 0;

  if (!hasSource) {
    return <OnboardingChecklist hasSource={false} hasLead={false} />;
  }

  const [stats, chartData, recentLeads] = await Promise.all([
    getOverviewStats(organization.id, organization.timezone),
    getLeadsPerDay(organization.id, organization.timezone),
    getRecentLeads(organization.id),
  ]);

  if (stats.total === 0) {
    return <OnboardingChecklist hasSource={true} hasLead={false} />;
  }

  return (
    <div className="space-y-6">
      <AutoRefresh intervalMs={10_000} />
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900">
            Workspace Overview
          </h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            Real-time lead ingestion metrics for {organization.name}.
          </p>
        </div>
        <Button
          asChild
          className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 shadow-sm text-xs font-semibold h-10 px-4"
        >
          <Link href="/dashboard/sources/new">
            <Plus className="size-3.5 mr-1.5" />
            Add Lead Source
          </Link>
        </Button>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total leads" value={stats.total} icon={Users} />
        <StatCard label="Today" value={stats.today} icon={CalendarDays} />
        <StatCard label="Last 7 days" value={stats.last7} icon={TrendingUp} />
        <StatCard label="Last 30 days" value={stats.last30} icon={TrendingUp} />
      </div>

      {/* Chart & Sources Breakdown */}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
          <div className="mb-4">
            <h3 className="text-base font-bold text-neutral-900">
              Leads Per Day
            </h3>
            <p className="text-xs text-neutral-500">
              Trailing 14-day ingestion volume
            </p>
          </div>
          <LeadsChart data={chartData} />
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
          <div className="mb-4">
            <h3 className="text-base font-bold text-neutral-900">
              Leads by Channel
            </h3>
            <p className="text-xs text-neutral-500">
              Distribution across connected sources
            </p>
          </div>
          <div className="overflow-hidden rounded-xl border border-[#ECE9E2]">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#FAF8F5] hover:bg-[#FAF8F5]">
                  <TableHead className="text-xs font-semibold text-neutral-700">
                    Source
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-neutral-700">
                    Type
                  </TableHead>
                  <TableHead className="text-right text-xs font-semibold text-neutral-700">
                    Leads
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sources.map((s) => (
                  <TableRow key={s.id} className="hover:bg-[#FAF8F5]">
                    <TableCell className="font-semibold text-neutral-900 text-xs">
                      {s.name}
                    </TableCell>
                    <TableCell>
                      <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EA] px-2 py-0.5 text-[10px] font-medium text-neutral-800">
                        {s.type.replace(/_/g, " ")}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-900">
                      {s.count}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {/* Recent Leads Table Card */}
      <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-neutral-900">
              Recent Ingested Leads
            </h3>
            <p className="text-xs text-neutral-500">
              Latest submissions captured in real time
            </p>
          </div>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="rounded-xl border-[#D8D5CD] text-xs font-medium hover:bg-[#FAF8F5]"
          >
            <Link href="/dashboard/leads">
              <span>View all leads</span>
              <ArrowRight className="ml-1 size-3.5" />
            </Link>
          </Button>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#ECE9E2]">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#FAF8F5] hover:bg-[#FAF8F5]">
                <TableHead className="text-xs font-semibold text-neutral-700">
                  Received At
                </TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">
                  Name
                </TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">
                  Email
                </TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">
                  Channel
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentLeads.map((lead) => (
                <TableRow key={lead.id} className="hover:bg-[#FAF8F5] text-xs">
                  <TableCell className="text-neutral-500 font-mono text-[11px]">
                    {formatInZone(lead.receivedAt, organization.timezone)}
                  </TableCell>
                  <TableCell className="font-semibold text-neutral-900">
                    {lead.name ?? "—"}
                  </TableCell>
                  <TableCell className="text-neutral-600 font-mono text-[11px]">
                    {lead.email ?? "—"}
                  </TableCell>
                  <TableCell>
                    <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EA] px-2 py-0.5 text-[10px] font-medium text-neutral-800">
                      {lead.sourceName}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}

function OnboardingChecklist({
  hasSource,
  hasLead,
}: {
  hasSource: boolean;
  hasLead: boolean;
}) {
  const steps = [
    { label: "Company workspace created", done: true },
    {
      label: "Connect your first lead source (Meta, Google, Webhook)",
      done: hasSource,
    },
    { label: "Receive and verify your first incoming lead", done: hasLead },
  ];

  return (
    <div className="mx-auto max-w-xl py-8">
      <div className="text-center mb-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900">
          Welcome to LeadHub
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-neutral-600">
          Complete these quick steps to activate your real-time lead inbox.
        </p>
      </div>

      <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-8 shadow-[0_16px_50px_rgba(0,0,0,0.05)] space-y-6">
        <div className="space-y-3.5">
          {steps.map((step, idx) => (
            <div
              key={step.label}
              className={`flex items-center gap-3.5 rounded-xl border p-3.5 transition-colors ${
                step.done
                  ? "border-[#ECE9E2] bg-[#FAF8F5]"
                  : idx === 1 && !hasSource
                    ? "border-neutral-900 bg-white shadow-2xs ring-1 ring-neutral-900"
                    : "border-[#ECE9E2] bg-white"
              }`}
            >
              {step.done ? (
                <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                  <CheckCircle2 className="size-4 text-emerald-700" />
                </div>
              ) : (
                <div className="flex size-6 shrink-0 items-center justify-center rounded-full border border-neutral-300 text-xs font-bold text-neutral-600">
                  {idx + 1}
                </div>
              )}
              <span
                className={`text-xs sm:text-sm font-medium ${step.done ? "text-neutral-500 line-through" : "text-neutral-900"}`}
              >
                {step.label}
              </span>
            </div>
          ))}
        </div>

        {!hasSource && (
          <Button
            asChild
            className="w-full h-11 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 shadow-sm text-xs font-semibold cursor-pointer"
          >
            <Link
              href="/dashboard/sources/new"
              className="flex items-center justify-center gap-2"
            >
              <Radio className="size-4" />
              <span>Connect your first lead source</span>
              <ArrowRight className="size-4 ml-1" />
            </Link>
          </Button>
        )}

        {hasSource && !hasLead && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 text-center">
            <p className="text-xs font-medium text-amber-900">
              Source connected! Waiting for your first submission to arrive…
            </p>
            <p className="text-[11px] text-amber-700 mt-1">
              You can test the source directly by clicking &ldquo;Send test
              lead&rdquo; in the Sources tab.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
