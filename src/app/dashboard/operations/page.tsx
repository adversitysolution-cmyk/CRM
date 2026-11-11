import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Filter,
  PhoneCall,
  UserMinus,
  Users,
} from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { addDays, formatDateInZone } from "@/lib/timezone";
import {
  getOperationsReport,
  type OperationsFilters,
} from "@/lib/queries/operations-report";
import { formatMinutes } from "@/lib/response-stats";
import { OperationsActivityChart } from "@/components/reports/operations-activity-chart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata: Metadata = { title: "Operations Report" };
const param = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;
const exportHref = (filters: OperationsFilters) => {
  const query = new URLSearchParams({ format: "csv" });
  Object.entries(filters).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  return `/dashboard/operations/export?${query}`;
};

export default async function OperationsReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { organization, membership } = await requireOrg();
  if (!(["OWNER", "ADMIN"] as string[]).includes(membership.role))
    redirect("/dashboard");
  const params = await searchParams;
  const today = formatDateInZone(new Date(), organization.timezone);
  const filters: OperationsFilters = {
    from: param(params.from) ?? addDays(today, -6),
    to: param(params.to) ?? today,
    pipeline: param(params.pipeline),
    team: param(params.team),
    member: param(params.member),
  };
  const report = await getOperationsReport(
    organization.id,
    organization.timezone,
    filters,
  );
  const s = report.summary;
  const cards = [
    {
      label: "Open workload",
      value: s.open,
      note: "Current active leads",
      icon: Users,
    },
    {
      label: "Unassigned",
      value: s.unassigned,
      note: "Needs an owner",
      icon: UserMinus,
      urgent: s.unassigned > 0,
    },
    {
      label: "Overdue follow-ups",
      value: s.overdue,
      note: "Current backlog",
      icon: AlertTriangle,
      urgent: s.overdue > 0,
    },
    {
      label: "Calls in period",
      value: s.calls,
      note: `${s.connected} connected`,
      icon: PhoneCall,
    },
  ];
  const r = s.responses;
  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-2 inline-flex rounded-full border border-[#CFD8F0] bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-600">
            Owner &amp; Admin
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950 sm:text-3xl">
            Daily operations
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-neutral-600">
            Monitor current workload and risks. Activity metrics follow the
            selected dates; open, overdue, stale and unassigned counts show the
            live backlog.
          </p>
        </div>
        <Link
          href={exportHref(filters)}
          className="inline-flex h-9 items-center gap-2 self-start rounded-lg bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700"
        >
          <Download className="size-3.5" />
          Download CSV
        </Link>
      </div>
      <form className="rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold text-neutral-800">
          <Filter className="size-3.5" />
          Report filters
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="From">
            <input
              name="from"
              type="date"
              defaultValue={filters.from ?? ""}
              className="h-9 w-full rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs text-foreground"
            />
          </Field>
          <Field label="To">
            <input
              name="to"
              type="date"
              defaultValue={filters.to ?? ""}
              className="h-9 w-full rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs text-foreground"
            />
          </Field>
          <Select
            label="Pipeline"
            name="pipeline"
            value={filters.pipeline}
            options={report.options.pipelines}
            all="All pipelines"
          />
          <Select
            label="Team"
            name="team"
            value={filters.team}
            options={report.options.teams}
            all="All teams"
          />
          <Select
            label="Member"
            name="member"
            value={filters.member}
            options={report.options.members}
            all="All members"
          />
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Link
            href="/dashboard/operations"
            className="inline-flex h-8 items-center px-3 text-xs font-semibold text-neutral-600"
          >
            Reset
          </Link>
          <button className="h-8 rounded-lg bg-brand px-4 text-xs font-semibold text-white">
            Apply filters
          </button>
        </div>
      </form>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, note, icon: Icon, urgent }) => (
          <div
            key={label}
            className={`rounded-2xl border bg-white p-5 shadow-2xs ${urgent ? "border-rose-200" : "border-[#DCE3F5]"}`}
          >
            <div className="flex justify-between">
              <p className="text-xs font-semibold text-neutral-500">{label}</p>
              <Icon
                className={`size-4 ${urgent ? "text-rose-600" : "text-neutral-500"}`}
              />
            </div>
            <p className="mt-3 text-3xl font-extrabold tabular-nums text-neutral-950">
              {value}
            </p>
            <p className="mt-1 text-[11px] text-neutral-500">{note}</p>
          </div>
        ))}
      </div>
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <h2 className="text-sm font-bold text-foreground">How fast customers were answered</h2>
        <p className="mt-0.5 text-[11px] text-neutral-500">
          Counted only while the team was open, so a message at night is timed from the morning. Your target is {s.targetMinutes} minutes.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Metric label="Customers answered" value={r.answered} />
          <Metric label="Average wait" value={formatMinutes(r.averageMinutes)} />
          <Metric label="Typical wait (median)" value={formatMinutes(r.medianMinutes)} />
          <Metric label="Answered within target" value={r.withinTargetPercent === null ? "–" : `${r.withinTargetPercent}%`} urgent={r.withinTargetPercent !== null && r.withinTargetPercent < 80} />
          <Metric label="Times someone was late" value={r.late} urgent={r.late > 0} />
        </div>
      </section>
      {s.inactive > 0 && (
        <p className="rounded-xl border border-[#DCE3F5] bg-[#F5F8FF] px-4 py-2.5 text-xs text-neutral-700">
          <strong>{s.inactive.toLocaleString("en-IN")}</strong> inactive lead{s.inactive === 1 ? " is" : "s are"} set aside and not counted above. <Link href="/dashboard/inactive" className="font-semibold text-brand underline">Review them</Link>
        </p>
      )}
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <h2 className="text-sm font-bold text-foreground">What is holding people back</h2>
        <p className="mt-0.5 text-[11px] text-neutral-500">Open leads, by the reason the team noted. {report.barrierNotAsked} {report.barrierNotAsked === 1 ? "person has" : "people have"} been spoken to but not asked yet.</p>
        {report.barriers.every((item) => item.count === 0) ? (
          <p className="mt-4 text-xs text-neutral-500">Nothing noted yet. On a lead&apos;s page, tap the reason they give for not buying.</p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {report.barriers.map((item) => {
              const top = Math.max(1, ...report.barriers.map((row) => row.count));
              return (
                <li key={item.key} className="flex items-center gap-3 text-xs">
                  <span className="w-44 shrink-0 font-semibold text-neutral-700">{item.label}</span>
                  <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#ECF1FF]"><span className="block h-full rounded-full bg-brand" style={{ width: `${(item.count / top) * 100}%` }} /></span>
                  <span className="w-8 shrink-0 text-right font-bold tabular-nums text-foreground">{item.count}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <div className="grid gap-6 xl:grid-cols-5">
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs xl:col-span-3">
          <h2 className="text-sm font-bold text-foreground">Activity trend</h2>
          <p className="mb-4 mt-0.5 text-[11px] text-neutral-500">
            Calls and stage movements during the selected period.
          </p>
          <OperationsActivityChart data={report.daily} />
        </section>
        <section className="rounded-2xl border border-[#DCE3F5] bg-brand-800 p-5 text-white xl:col-span-2">
          <h2 className="text-sm font-bold">Execution snapshot</h2>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <DarkMetric label="New leads" value={s.newLeads} />
            <DarkMetric label="Stage moves" value={s.stageMoves} />
            <DarkMetric label="Stale leads" value={s.stale} />
            <DarkMetric
              label="Connection rate"
              value={
                s.calls ? `${Math.round((s.connected / s.calls) * 100)}%` : "0%"
              }
            />
          </div>
        </section>
      </div>
      <Section
        title="Team workload"
        subtitle="Live assigned work alongside activity completed in the selected period"
      >
        <Table>
          <TableHeader>
            <TableRow className="bg-[#F5F8FF]">
              <Head>Member</Head>
              <Head right>Open</Head>
              <Head right>Overdue</Head>
              <Head right>Untouched</Head>
              <Head right>Calls</Head>
              <Head right>Connected</Head>
              <Head right>Stage moves</Head>
              <Head right>Answered</Head>
              <Head right>Avg wait</Head>
              <Head right>On time</Head>
              <Head right>Late</Head>
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.workload.map((row) => (
              <TableRow key={row.id} className="border-[#E9EEFC]">
                <TableCell>
                  <p className="text-xs font-semibold text-foreground">
                    {row.name}
                  </p>
                  <p className="text-[10px] text-neutral-500">
                    {row.title || row.role} ·{" "}
                    {row.teams.join(", ") || "No team"}
                  </p>
                </TableCell>
                <Num>{row.open}</Num>
                <Num urgent={row.overdue > 0}>{row.overdue}</Num>
                <Num urgent={row.untouched > 0}>{row.untouched}</Num>
                <Num>{row.calls}</Num>
                <Num>{row.connected}</Num>
                <Num>{row.stageMoves}</Num>
                <Num>{row.responses.answered}</Num>
                <Num>{formatMinutes(row.responses.averageMinutes)}</Num>
                <Num urgent={row.responses.withinTargetPercent !== null && row.responses.withinTargetPercent < 80}>{row.responses.withinTargetPercent === null ? "–" : `${row.responses.withinTargetPercent}%`}</Num>
                <Num urgent={row.responses.late > 0}>{row.responses.late}</Num>
              </TableRow>
            ))}
            {!report.workload.length && (
              <TableRow>
                <TableCell
                  colSpan={11}
                  className="py-8 text-center text-xs text-neutral-500"
                >
                  No team members match these filters.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Section>
      <Section
        title="Attention queue"
        subtitle="The first leads an Admin should resolve"
      >
        <div className="divide-y divide-[#E9EEFC]">
          {report.attention.map((lead) => (
            <Link
              key={`${lead.id}:${lead.reason}`}
              href={`/dashboard/calls/${lead.id}`}
              className="flex items-center gap-3 px-5 py-3 hover:bg-[#F5F8FF]"
            >
              <span className="size-2 rounded-full bg-rose-500" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-foreground">
                  {lead.name} · {lead.stage}
                </p>
                <p className="truncate text-[10px] text-neutral-500">
                  {lead.reason} · {lead.owner} · {lead.pipeline}
                </p>
              </div>
              <ArrowUpRight className="size-3.5 text-neutral-400" />
            </Link>
          ))}
          {!report.attention.length && (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto size-6 text-emerald-500" />
              <p className="mt-2 text-xs font-semibold text-neutral-700">
                No operational risks found
              </p>
            </div>
          )}
        </div>
      </Section>
    </div>
  );
}
function Metric({ label, value, urgent = false }: { label: string; value: string | number; urgent?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${urgent ? "border-rose-200 bg-rose-50/40" : "border-[#E5EBFA] bg-[#F5F8FF]"}`}>
      <p className="text-[10px] font-semibold text-neutral-500">{label}</p>
      <p className={`mt-1 text-2xl font-extrabold tabular-nums ${urgent ? "text-rose-600" : "text-neutral-950"}`}>{value}</p>
    </div>
  );
}
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="space-y-1 text-[10px] font-semibold text-neutral-500">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Select({
  label,
  name,
  value,
  options,
  all,
}: {
  label: string;
  name: string;
  value?: string | null;
  options: { id: string; name: string }[];
  all: string;
}) {
  return (
    <Field label={label}>
      <select
        name={name}
        defaultValue={value ?? ""}
        className="h-9 w-full rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs text-foreground"
      >
        <option value="">{all}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </Field>
  );
}
function DarkMetric({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <p className="text-[10px] text-neutral-400">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tabular-nums">{value}</p>
    </div>
  );
}
function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
      <div className="p-5 pb-3">
        <h2 className="text-sm font-bold text-foreground">{title}</h2>
        <p className="mt-0.5 text-[11px] text-neutral-500">{subtitle}</p>
      </div>
      {children}
    </section>
  );
}
function Head({
  children,
  right = false,
}: {
  children: React.ReactNode;
  right?: boolean;
}) {
  return (
    <TableHead
      className={`${right ? "text-right" : ""} text-[10px] font-bold uppercase tracking-wide text-neutral-600`}
    >
      {children}
    </TableHead>
  );
}
function Num({
  children,
  urgent = false,
}: {
  children: React.ReactNode;
  urgent?: boolean;
}) {
  return (
    <TableCell
      className={`text-right text-xs font-semibold tabular-nums ${urgent ? "text-rose-600" : "text-neutral-800"}`}
    >
      {children}
    </TableCell>
  );
}
