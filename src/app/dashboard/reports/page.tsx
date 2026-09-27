import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  Clock3,
  Download,
  Filter,
  IndianRupee,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { formatINR } from "@/lib/currency";
import {
  getOwnerReport,
  type OwnerReportFilters,
} from "@/lib/queries/owner-reports";
import { addDays, formatDateInZone, formatInZone } from "@/lib/timezone";
import type { LeadHealth } from "@/lib/lead-health";
import { OwnerReportTrend } from "@/components/reports/owner-report-trend";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata: Metadata = { title: "Owner Report" };

type Search = Promise<Record<string, string | string[] | undefined>>;
const value = (entry: string | string[] | undefined) =>
  typeof entry === "string" ? entry : undefined;
const percent = (amount: number) =>
  `${amount.toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`;
const compactMoney = (amount: number) =>
  formatINR(amount, { maximumFractionDigits: 0 });
const responseTime = (minutes: number) =>
  minutes >= 60
    ? `${(minutes / 60).toFixed(1)} hrs`
    : `${Math.round(minutes)} min`;

function optionLabel(name: string, fallback: string) {
  return name || fallback;
}

function exportHref(filters: OwnerReportFilters, format: "xlsx" | "csv") {
  const query = new URLSearchParams({ format });
  Object.entries(filters).forEach(([key, val]) => {
    if (val) query.set(key, val);
  });
  return `/dashboard/reports/export?${query}`;
}

function memberReportHref(filters: OwnerReportFilters, userId: string) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, val]) => {
    if (val && key !== "member") query.set(key, val);
  });
  query.set("member", userId);
  return `/dashboard/reports?${query}`;
}

export default async function OwnerReportPage({
  searchParams,
}: {
  searchParams: Search;
}) {
  const { organization, membership } = await requireOrg();
  if (membership.role !== "OWNER") redirect("/dashboard");

  const params = await searchParams;
  const today = formatDateInZone(new Date(), organization.timezone);
  const outcome = value(params.outcome);
  const filters: OwnerReportFilters = {
    from: value(params.from) ?? addDays(today, -29),
    to: value(params.to) ?? today,
    pipeline: value(params.pipeline),
    source: value(params.source),
    campaign: value(params.campaign),
    team: value(params.team),
    member: value(params.member),
    outcome:
      outcome === "open" || outcome === "won" || outcome === "lost"
        ? outcome
        : null,
    health: ["HOT", "WARM", "COLD", "STALE"].includes(String(value(params.health)))
      ? value(params.health) as LeadHealth
      : null,
  };
  const report = await getOwnerReport(
    organization.id,
    organization.timezone,
    filters,
  );
  const s = report.summary;
  const cards = [
    {
      label: "Leads received",
      value: s.total.toLocaleString("en-IN"),
      note: `${s.open} currently open`,
      icon: Users,
    },
    {
      label: "Open pipeline",
      value: compactMoney(s.openValue),
      note: `${s.open} active opportunities`,
      icon: IndianRupee,
    },
    {
      label: "Won value",
      value: compactMoney(s.wonValue),
      note: `${s.won} leads won`,
      icon: TrendingUp,
    },
    {
      label: "Win rate",
      value: percent(s.winRate),
      note: "Won ÷ closed leads",
      icon: Target,
    },
  ];
  const attention = [
    ["No first response", report.attention.noFirstResponse],
    ["Overdue follow-ups", report.attention.overdueFollowUps],
    ["Stale for 3+ days", report.attention.stale],
    ["Quotes awaiting reply", report.attention.awaitingQuotationResponse],
    ["Missed meetings", report.attention.missedMeetings],
    ["Failed automations", report.attention.failedAutomations],
  ] as const;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#DEDAD2] bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-600">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Owner only
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950 sm:text-3xl">
            Business performance
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-neutral-600">
            One view of pipeline health, revenue, sources and team execution.
            Pipeline totals use leads received in the selected dates; member
            calls, moves and conversions use the date the work was completed.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={exportHref(filters, "csv")}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#D8D5CD] bg-white px-3 text-xs font-semibold text-neutral-800 shadow-2xs hover:bg-[#F2EFE9]"
          >
            <Download className="size-3.5" />
            CSV
          </Link>
          <Link
            href={exportHref(filters, "xlsx")}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-neutral-900 px-3 text-xs font-semibold text-white shadow-sm hover:bg-neutral-800"
          >
            <Download className="size-3.5" />
            Full Excel report
          </Link>
        </div>
      </div>

      <form className="rounded-2xl border border-[#E2DFD8] bg-white p-4 shadow-2xs">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold text-neutral-800">
          <Filter className="size-3.5" />
          Report filters
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-9">
          <label className="text-[10px] font-semibold text-neutral-500">
            From
            <input
              name="from"
              type="date"
              defaultValue={filters.from ?? ""}
              className="mt-1 h-9 w-full rounded-lg border border-[#D8D5CD] bg-white px-2 text-xs text-neutral-900"
            />
          </label>
          <label className="text-[10px] font-semibold text-neutral-500">
            Lead health
            <select
              name="health"
              defaultValue={filters.health ?? ""}
              className="mt-1 h-9 w-full rounded-lg border border-[#D8D5CD] bg-white px-2 text-xs text-neutral-900"
            >
              <option value="">All health</option>
              <option value="HOT">Hot</option>
              <option value="WARM">Warm</option>
              <option value="COLD">Cold</option>
              <option value="STALE">Stale</option>
            </select>
          </label>
          <label className="text-[10px] font-semibold text-neutral-500">
            To
            <input
              name="to"
              type="date"
              defaultValue={filters.to ?? ""}
              className="mt-1 h-9 w-full rounded-lg border border-[#D8D5CD] bg-white px-2 text-xs text-neutral-900"
            />
          </label>
          <FilterSelect
            name="pipeline"
            label="Pipeline"
            value={filters.pipeline}
            options={report.options.pipelines}
            all="All pipelines"
          />
          <FilterSelect
            name="source"
            label="Source"
            value={filters.source}
            options={report.options.sources}
            all="All sources"
          />
          <FilterSelect
            name="campaign"
            label="Campaign"
            value={filters.campaign}
            options={report.options.campaigns}
            all="All campaigns"
          />
          <FilterSelect
            name="team"
            label="Team"
            value={filters.team}
            options={report.options.teams}
            all="All teams"
          />
          <FilterSelect
            name="member"
            label="Member"
            value={filters.member}
            options={report.options.members}
            all="All members"
          />
          <label className="text-[10px] font-semibold text-neutral-500">
            Outcome
            <select
              name="outcome"
              defaultValue={filters.outcome ?? ""}
              className="mt-1 h-9 w-full rounded-lg border border-[#D8D5CD] bg-white px-2 text-xs text-neutral-900"
            >
              <option value="">All outcomes</option>
              <option value="open">Open</option>
              <option value="won">Won</option>
              <option value="lost">Lost</option>
            </select>
          </label>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Link
            href="/dashboard/reports"
            className="inline-flex h-8 items-center rounded-lg px-3 text-xs font-semibold text-neutral-600 hover:bg-neutral-100"
          >
            Reset
          </Link>
          <button className="h-8 rounded-lg bg-neutral-900 px-4 text-xs font-semibold text-white hover:bg-neutral-800">
            Apply filters
          </button>
        </div>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value: cardValue, note, icon: Icon }) => (
          <div
            key={label}
            className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-500">
                {label}
              </span>
              <span className="rounded-lg bg-[#F4F1EA] p-2">
                <Icon className="size-4 text-neutral-700" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-tight text-neutral-950 tabular-nums">
              {cardValue}
            </p>
            <p className="mt-1 text-[11px] text-neutral-500">{note}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs xl:col-span-2">
          <h2 className="text-sm font-bold text-neutral-900">Lead trend</h2>
          <p className="mb-3 mt-0.5 text-[11px] text-neutral-500">
            Daily leads received, with their current won or lost outcome.
          </p>
          <OwnerReportTrend data={report.trend} />
        </section>
        <section className="rounded-2xl border border-[#E2DFD8] bg-neutral-950 p-5 text-white shadow-sm">
          <h2 className="text-sm font-bold">Revenue snapshot</h2>
          <p className="mt-0.5 text-[11px] text-neutral-400">
            Commercial totals for the selected lead cohort.
          </p>
          <div className="mt-5 space-y-4">
            <Metric
              label="Latest active quotations"
              value={compactMoney(s.quotedValue)}
            />
            <Metric
              label="Payments received"
              value={compactMoney(s.paymentTotal)}
            />
            <Metric
              label="Outstanding on won value"
              value={compactMoney(s.outstandingValue)}
            />
            <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
              <Metric
                label="First response"
                value={responseTime(s.averageResponseMinutes)}
                small
              />
              <Metric
                label="Sales cycle"
                value={`${s.averageSalesCycleDays} days`}
                small
              />
            </div>
          </div>
        </section>
      </div>

      <ReportTable
        title="Pipeline movement"
        subtitle="Current value, throughput and time spent at each configured stage."
        headers={[
          "Pipeline / stage",
          "Current",
          "Value",
          "Entered",
          "Progressed",
          "Progression",
          "Avg time",
        ]}
        empty="No configured stages match this report."
      >
        {report.stageMetrics.map((row) => (
          <TableRow key={row.id} className="border-[#F0EDE6]">
            <TableCell>
              <p className="text-xs font-semibold text-neutral-900">
                {row.name}
              </p>
              <p className="text-[10px] text-neutral-500">{row.pipelineName}</p>
            </TableCell>
            <NumberCell>{row.currentLeads}</NumberCell>
            <NumberCell>{compactMoney(row.currentValue)}</NumberCell>
            <NumberCell>{row.entered}</NumberCell>
            <NumberCell>{row.progressed}</NumberCell>
            <NumberCell>{percent(row.progressionRate)}</NumberCell>
            <NumberCell>{row.averageDays} days</NumberCell>
          </TableRow>
        ))}
      </ReportTable>

      <div className="grid gap-6 xl:grid-cols-2">
        <ReportTable
          title="Source performance"
          subtitle="See which channels create volume, wins and value."
          headers={["Source", "Leads", "Open", "Won", "Win rate", "Won value"]}
          empty="No source data matches this report."
        >
          {report.sourcePerformance.map((row) => (
            <TableRow key={row.name} className="border-[#F0EDE6]">
              <TableCell className="text-xs font-semibold text-neutral-900">
                {row.name}
              </TableCell>
              <NumberCell>{row.leads}</NumberCell>
              <NumberCell>{row.open}</NumberCell>
              <NumberCell>{row.won}</NumberCell>
              <NumberCell>{percent(row.winRate)}</NumberCell>
              <NumberCell>{compactMoney(row.wonValue)}</NumberCell>
            </TableRow>
          ))}
        </ReportTable>
        <ReportTable
          title="Team performance"
          subtitle="Current ownership and results by business team."
          headers={["Team", "Members", "Assigned", "Open", "Converted in period", "Converted value"]}
          empty="No teams have been created."
        >
          {report.teamPerformance.map((row) => (
            <TableRow key={row.id} className="border-[#F0EDE6]">
              <TableCell>
                <p className="text-xs font-semibold text-neutral-900">
                  {row.name}
                </p>
                <p className="text-[10px] text-neutral-500">
                  {compactMoney(row.openValue)} open
                </p>
              </TableCell>
              <NumberCell>{row.members}</NumberCell>
              <NumberCell>{row.assigned}</NumberCell>
              <NumberCell>{row.open}</NumberCell>
              <NumberCell>{row.achievedWon}</NumberCell>
              <NumberCell>{compactMoney(row.achievedWonValue)}</NumberCell>
            </TableRow>
          ))}
        </ReportTable>
      </div>

      <ReportTable
        title="Campaign performance"
        subtitle="Compare campaign volume, conversion and pipeline value."
        headers={[
          "Campaign",
          "Leads",
          "Open",
          "Won",
          "Lost",
          "Win rate",
          "Won value",
        ]}
        empty="No campaign data matches this report."
      >
        {report.campaignPerformance.map((row) => (
          <TableRow key={row.name} className="border-[#F0EDE6]">
            <TableCell className="text-xs font-semibold text-neutral-900">
              {row.name}
            </TableCell>
            <NumberCell>{row.leads}</NumberCell>
            <NumberCell>{row.open}</NumberCell>
            <NumberCell>{row.won}</NumberCell>
            <NumberCell>{row.lost}</NumberCell>
            <NumberCell>{percent(row.winRate)}</NumberCell>
            <NumberCell>{compactMoney(row.wonValue)}</NumberCell>
          </TableRow>
        ))}
      </ReportTable>

      <section className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-2">
          <AlertTriangle className="size-4 text-amber-600" />
          <h2 className="text-sm font-bold text-neutral-900">
            Needs attention
          </h2>
        </div>
        <p className="mt-0.5 text-[11px] text-neutral-500">
          Operational risks that can be acted on now.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {attention.map(([label, count]) => (
            <div
              key={label}
              className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3"
            >
              <p className="text-xl font-extrabold tabular-nums text-neutral-900">
                {count}
              </p>
              <p className="mt-0.5 text-[10px] font-medium text-neutral-600">
                {label}
              </p>
            </div>
          ))}
        </div>
        {report.attention.leads.length > 0 && (
          <div className="mt-4 divide-y divide-[#F0EDE6] rounded-xl border border-[#ECE9E2]">
            {report.attention.leads.slice(0, 8).map((lead) => (
              <Link
                key={lead.id}
                href={`/dashboard/calls/${lead.id}`}
                className="flex items-center gap-3 p-3 hover:bg-[#FAF8F5]"
              >
                <Clock3 className="size-3.5 text-amber-600" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-neutral-900">
                    {lead.name} · {lead.stageName}
                  </p>
                  <p className="truncate text-[10px] text-neutral-500">
                    {lead.reasons.join(" · ")} · {lead.assigneeName}
                  </p>
                </div>
                <ArrowUpRight className="size-3.5 text-neutral-400" />
              </Link>
            ))}
          </div>
        )}
      </section>

      <ReportTable
        title="Member performance"
        subtitle="Calls, stage work and conversions performed during the selected dates. Select a member to inspect their leads."
        headers={[
          "Member",
          "Assigned",
          "Open",
          "Calls",
          "Connection",
          "Stage moves",
          "Converted",
          "Converted value",
        ]}
        empty="No members have been added."
      >
        {report.memberPerformance.map((row) => (
          <TableRow key={row.userId} className="border-[#F0EDE6]">
            <TableCell>
              <Link
                href={memberReportHref(filters, row.userId)}
                className="text-xs font-semibold text-neutral-900 hover:underline"
              >
                {row.name}
              </Link>
              <p className="text-[10px] text-neutral-500">
                {row.title || row.role} ·{" "}
                {row.teamNames.join(", ") || "No team"}
              </p>
            </TableCell>
            <NumberCell>{row.assigned}</NumberCell>
            <NumberCell>{row.open}</NumberCell>
            <NumberCell>{row.calls}</NumberCell>
            <NumberCell>{percent(row.connectionRate)}</NumberCell>
            <NumberCell>{row.stageMoves}</NumberCell>
            <NumberCell>{row.wonMoves}</NumberCell>
            <NumberCell>{compactMoney(row.wonValue)}</NumberCell>
          </TableRow>
        ))}
      </ReportTable>

      <ReportTable
        title="Lead ledger"
        subtitle={`Every lead behind this report (${report.leads.length.toLocaleString("en-IN")} total). Excel and CSV include the complete filtered set.`}
        headers={[
          "Lead",
          "Received",
          "Source",
          "Pipeline / stage",
          "Outcome",
          "Owner",
          "Value",
        ]}
        empty="No leads match the selected filters."
      >
        {report.leads.slice(0, 50).map((lead) => (
          <TableRow key={lead.id} className="border-[#F0EDE6]">
            <TableCell>
              <Link
                href={`/dashboard/calls/${lead.id}`}
                className="text-xs font-semibold text-neutral-900 hover:underline"
              >
                {lead.name || "Unnamed lead"}
              </Link>
              <p className="text-[10px] text-neutral-500">
                {lead.phone || lead.email || "No contact"}
              </p>
            </TableCell>
            <TableCell className="whitespace-nowrap text-[11px] text-neutral-600">
              {formatInZone(new Date(lead.receivedAt), organization.timezone)}
            </TableCell>
            <TableCell className="text-xs text-neutral-700">
              {lead.sourceName}
            </TableCell>
            <TableCell>
              <p className="text-xs text-neutral-800">{lead.stageName}</p>
              <p className="text-[10px] text-neutral-500">
                {lead.pipelineName || "Legacy"}
              </p>
            </TableCell>
            <TableCell>
              <span
                className={`rounded-full px-2 py-1 text-[10px] font-bold ${lead.outcome === "Won" ? "bg-emerald-50 text-emerald-700" : lead.outcome === "Lost" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}
              >
                {lead.outcome}
              </span>
            </TableCell>
            <TableCell className="text-xs text-neutral-700">
              {lead.assigneeName || "Unassigned"}
            </TableCell>
            <NumberCell>{compactMoney(lead.value)}</NumberCell>
          </TableRow>
        ))}
      </ReportTable>
    </div>
  );
}

function FilterSelect({
  name,
  label,
  value: selected,
  options,
  all,
}: {
  name: string;
  label: string;
  value?: string | null;
  options: { id: string; name: string }[];
  all: string;
}) {
  return (
    <label className="text-[10px] font-semibold text-neutral-500">
      {label}
      <select
        name={name}
        defaultValue={selected ?? ""}
        className="mt-1 h-9 w-full rounded-lg border border-[#D8D5CD] bg-white px-2 text-xs text-neutral-900"
      >
        <option value="">{all}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {optionLabel(option.name, "Unnamed")}
          </option>
        ))}
      </select>
    </label>
  );
}
function Metric({
  label,
  value,
  small = false,
}: {
  label: string;
  value: string;
  small?: boolean;
}) {
  return (
    <div>
      <p className="text-[10px] font-medium text-neutral-400">{label}</p>
      <p
        className={`${small ? "text-base" : "text-xl"} mt-0.5 font-extrabold tabular-nums`}
      >
        {value}
      </p>
    </div>
  );
}
function NumberCell({ children }: { children: React.ReactNode }) {
  return (
    <TableCell className="text-right text-xs font-semibold tabular-nums text-neutral-800">
      {children}
    </TableCell>
  );
}
function ReportTable({
  title,
  subtitle,
  headers,
  empty,
  children,
}: {
  title: string;
  subtitle: string;
  headers: string[];
  empty: string;
  children: React.ReactNode;
}) {
  const hasRows = Array.isArray(children)
    ? children.length > 0
    : Boolean(children);
  return (
    <section className="overflow-hidden rounded-2xl border border-[#E2DFD8] bg-white shadow-2xs">
      <div className="p-5 pb-3">
        <h2 className="text-sm font-bold text-neutral-900">{title}</h2>
        <p className="mt-0.5 text-[11px] text-neutral-500">{subtitle}</p>
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-[#ECE9E2] bg-[#FAF8F5] hover:bg-[#FAF8F5]">
              {headers.map((header, index) => (
                <TableHead
                  key={header}
                  className={`${index ? "text-right" : ""} whitespace-nowrap text-[10px] font-bold uppercase tracking-wide text-neutral-600`}
                >
                  {header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {hasRows ? (
              children
            ) : (
              <TableRow>
                <TableCell
                  colSpan={headers.length}
                  className="py-8 text-center text-xs text-neutral-500"
                >
                  {empty}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
