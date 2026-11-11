import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Flame,
  PhoneCall,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { getWorkerDashboard } from "@/lib/queries/worker-dashboard";
import { formatInZone } from "@/lib/timezone";
import { TrendChart } from "@/components/dashboard/trend-chart";
import { CalendarCard } from "@/components/dashboard/calendar-card";
import type { CalendarEvent } from "@/lib/queries/dashboard";

type Dashboard = Awaited<ReturnType<typeof getWorkerDashboard>>;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayLabel = (day: string) => {
  const [, month, date] = day.split("-").map(Number);
  return `${date} ${MONTHS[month - 1]}`;
};

/** A short, human summary of the day, built from the person's real numbers. */
function briefing(data: Dashboard) {
  const s = data.summary;
  const sentences: string[] = [];
  if (s.overdue > 0) sentences.push(`${s.overdue} follow-up${s.overdue === 1 ? " is" : "s are"} overdue, so start there.`);
  else if (s.dueToday > 0) sentences.push(`${s.dueToday} follow-up${s.dueToday === 1 ? " is" : "s are"} due today.`);
  if (s.untouched > 0) sentences.push(`${s.untouched} new lead${s.untouched === 1 ? " is" : "s are"} waiting for a first call.`);
  if (!sentences.length) sentences.push(s.open > 0 ? "Everything is up to date. A good moment to reach out to the leads that have gone quiet." : "Nothing is waiting for you right now.");
  const { calls, previousCalls } = data.week;
  if (calls > 0) {
    const change = previousCalls > 0 ? Math.round(((calls - previousCalls) / previousCalls) * 100) : null;
    sentences.push(`You made ${calls} call${calls === 1 ? "" : "s"} in the last 7 days${change === null ? "." : change >= 0 ? `, ${change}% more than the week before.` : `, ${Math.abs(change)}% fewer than the week before.`}`);
  }
  return sentences.join(" ");
}

export function WorkerDashboardView({
  data,
  name,
  role,
  title,
  timezone,
  calendar = null,
}: {
  data: Dashboard;
  name: string;
  role: "TELECALLER" | "MEMBER";
  title?: string | null;
  timezone: string;
  /** The person's own meetings and follow-ups. Only passed when they can host meetings. */
  calendar?: { todayKey: string; events: CalendarEvent[] } | null;
}) {
  const s = data.summary;
  const isTelecaller = role === "TELECALLER";
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", hour12: false }).format(new Date())) % 24;
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = new Intl.DateTimeFormat("en-IN", { timeZone: timezone, weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const firstName = name.split(" ")[0];
  const change = data.week.previousCalls > 0 ? Math.round(((data.week.calls - data.week.previousCalls) / data.week.previousCalls) * 100) : null;

  const cards = [
    { label: "My open leads", value: s.open, note: "Currently assigned to you", icon: Users, href: "/dashboard/calls" },
    { label: "Overdue", value: s.overdue, note: "Follow-ups needing action", icon: AlertCircle, urgent: s.overdue > 0, href: "/dashboard/calls" },
    { label: "Due today", value: s.dueToday, note: "Scheduled follow-ups", icon: Clock3, href: "/dashboard/calls" },
    {
      label: isTelecaller ? "Calls completed" : "Stage work completed",
      value: isTelecaller ? s.callsInPeriod : s.movesInPeriod,
      note: isTelecaller
        ? `${s.connectedInPeriod} connected · ${data.period.label.toLowerCase()}`
        : `${data.period.label}${data.showConverted ? ` · ${s.wonInPeriod} converted` : ""}`,
      icon: isTelecaller ? PhoneCall : CheckCircle2,
      href: "/dashboard/calls",
    },
  ];

  const trendLabels = data.trend.map((row) => dayLabel(row.day));
  return (
    <div className="space-y-6 pb-8">
      {/* Greeting */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1D1DB8] via-[#2A2AD6] to-[#4747E8] p-6 text-white shadow-[0_24px_48px_-28px_rgba(29,29,184,0.9)] sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-white/10 blur-2xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 right-24 size-64 rounded-full bg-[#E11D1D]/20 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">{title || (isTelecaller ? "Telecaller" : "Business member")} · {today}</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{greeting}, {firstName}</h1>
            <p className="mt-3 text-sm leading-relaxed text-white/85 sm:text-[15px]">{briefing(data)}</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link href="/dashboard/calls" className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-[#1D1DB8] shadow-sm transition-transform hover:-translate-y-0.5">
                {s.untouched > 0 || s.overdue > 0 ? "Start with my queue" : "Open my leads"} <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <HeroStat label="Calls today" value={data.callsToday} />
            <HeroStat label="Day streak" value={data.streak} icon={<Flame className="size-3.5 text-amber-300" />} />
            <HeroStat label="This week" value={data.week.calls} />
          </div>
        </div>
      </section>

      {calendar && <CalendarCard events={calendar.events} todayKey={calendar.todayKey} />}

      {/* Key numbers */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, note, icon: Icon, urgent, href }) => (
          <Link key={label} href={href} className={`group rounded-2xl border bg-white p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-md ${urgent ? "border-rose-200" : "border-[#DCE3F5]"}`}>
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-neutral-500">{label}</p>
              <span className={`rounded-xl p-2 ${urgent ? "bg-rose-50 text-rose-600" : "bg-[#ECF1FF] text-brand"}`}><Icon className="size-4" /></span>
            </div>
            <p className="mt-3 text-3xl font-extrabold tabular-nums text-neutral-950">{value}</p>
            <p className="mt-1 flex items-center justify-between text-[11px] text-neutral-500">{note}<ArrowUpRight className="size-3.5 text-neutral-300 transition-colors group-hover:text-brand" /></p>
          </Link>
        ))}
      </div>

      {/* Trend */}
      <section className="rounded-3xl border border-[#DCE3F5] bg-white p-5 shadow-2xs sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">Your calling trend</h2>
            <p className="mt-0.5 text-xs text-neutral-500">Calls you logged each day over the last two weeks.</p>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-semibold text-neutral-600">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-brand" />Calls</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-emerald-500" />Connected</span>
            {change !== null && (
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${change >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                {change >= 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
                {Math.abs(change)}% vs last week
              </span>
            )}
          </div>
        </div>
        <div className="mt-4">
          {data.trend.some((row) => row.calls > 0) ? (
            <TrendChart
              id="calls-trend"
              series={[
                { name: "Calls", color: "#1D1DB8", area: true, points: data.trend.map((row, index) => ({ label: trendLabels[index], value: row.calls })) },
                { name: "Connected", color: "#10B981", points: data.trend.map((row, index) => ({ label: trendLabels[index], value: row.connected })) },
              ]}
            />
          ) : (
            <div className="flex h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] text-center">
              <PhoneCall className="size-7 text-brand/40" />
              <p className="mt-2 text-sm font-semibold text-foreground">Your trend starts with your first call</p>
              <p className="mt-0.5 text-xs text-neutral-500">Log a call on any lead and this line fills in.</p>
            </div>
          )}
        </div>
      </section>

      {/* Performance */}
      <section className="rounded-3xl border border-[#DCE3F5] bg-white p-5 shadow-2xs sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">My performance</h2>
            <p className="mt-0.5 text-xs text-neutral-500">Your activity, and the health of the leads assigned to you.</p>
          </div>
          <div className="flex rounded-xl border border-[#CFD8F0] bg-[#F5F8FF] p-1">
            {([["today", "Today"], ["7d", "7 days"], ["month", "This month"]] as const).map(([value, label]) => (
              <Link key={value} href={`/dashboard?period=${value}`} className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors ${data.period.value === value ? "bg-brand text-white shadow-sm" : "text-neutral-600 hover:text-foreground"}`}>
                {label}
              </Link>
            ))}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <PerformanceMetric label="Calls" value={s.callsInPeriod} />
          <PerformanceMetric label="Connected" value={s.connectedInPeriod} />
          <PerformanceMetric label="Completed moves" value={s.movesInPeriod} />
          {data.showConverted && <PerformanceMetric label="Converted" value={s.wonInPeriod} tone="emerald" />}
          <PerformanceMetric label="Hot" value={data.health.HOT} tone="rose" />
          <PerformanceMetric label="Warm" value={data.health.WARM} tone="amber" />
          <PerformanceMetric label="Cold / stale" value={data.health.COLD + data.health.STALE} />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-5">
        <section className="rounded-3xl border border-[#DCE3F5] bg-white p-5 shadow-2xs sm:p-6 xl:col-span-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-foreground">What needs attention</h2>
              <p className="mt-0.5 text-xs text-neutral-500">Sorted by urgency from your assigned queue.</p>
            </div>
            <Sparkles className="size-4 text-brand" />
          </div>
          <div className="mt-4 divide-y divide-[#E9EEFC]">
            {data.priority.map((lead) => (
              <Link key={lead.id} href={`/dashboard/calls/${lead.id}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-[#F5F8FF]">
                <span className="size-2 shrink-0 rounded-full bg-brand-dot" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{lead.name} · {lead.stageName}</p>
                  <p className="truncate text-[11px] text-neutral-500">{lead.pipelineName} · {lead.reason}</p>
                </div>
                <ArrowRight className="size-4 text-neutral-300" />
              </Link>
            ))}
            {!data.priority.length && (
              <div className="py-10 text-center">
                <CheckCircle2 className="mx-auto size-7 text-emerald-500" />
                <p className="mt-2 text-sm font-semibold text-neutral-700">Your priority queue is clear</p>
                <p className="mt-0.5 text-xs text-neutral-500">Nothing is overdue and no new lead is waiting.</p>
              </div>
            )}
          </div>
        </section>
        <section className="rounded-3xl border border-[#DCE3F5] bg-white p-5 shadow-2xs sm:p-6 xl:col-span-2">
          <h2 className="text-base font-bold text-foreground">My workload by stage</h2>
          <p className="mt-0.5 text-xs text-neutral-500">Open leads in the stages you work.</p>
          <div className="mt-5 space-y-4">
            {data.stages.map((stage) => (
              <div key={stage.name}>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-neutral-700"><span className="size-2 rounded-full" style={{ backgroundColor: stage.color }} />{stage.name}</span>
                  <span className="font-bold tabular-nums">{stage.count}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#E6ECFB]">
                  <div className="h-full rounded-full transition-[width]" style={{ width: `${Math.max(8, (stage.count / Math.max(1, s.open)) * 100)}%`, backgroundColor: stage.color }} />
                </div>
              </div>
            ))}
            {!data.stages.length && <p className="py-10 text-center text-xs text-neutral-500">No open workload.</p>}
          </div>
        </section>
      </div>

      <section className="rounded-3xl border border-[#DCE3F5] bg-white p-5 shadow-2xs sm:p-6">
        <h2 className="text-base font-bold text-foreground">Recent completed work</h2>
        <p className="mt-0.5 text-xs text-neutral-500">Hand-offs stay visible after a lead leaves your queue.</p>
        <div className="mt-3 divide-y divide-[#E9EEFC]">
          {data.recentMoves.map((move) => (
            <div key={move.id} className="flex items-center gap-3 py-3">
              <span className="flex size-8 items-center justify-center rounded-full bg-emerald-50"><CheckCircle2 className="size-4 text-emerald-600" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{move.leadName} moved to {move.toStageName}</p>
                <p className="text-[11px] text-neutral-500">{move.toAssigneeName ? `Handed to ${move.toAssigneeName} · ` : ""}{formatInZone(new Date(move.createdAt), timezone)}</p>
              </div>
            </div>
          ))}
          {!data.recentMoves.length && <p className="py-8 text-center text-xs text-neutral-500">No completed stage moves yet.</p>}
        </div>
      </section>
    </div>
  );
}

function HeroStat({ label, value, icon }: { label: string; value: number; icon?: React.ReactNode }) {
  return (
    <div className="min-w-[84px] rounded-2xl bg-white/12 px-3.5 py-3 text-center ring-1 ring-white/20 backdrop-blur-sm">
      <p className="flex items-center justify-center gap-1 text-2xl font-extrabold tabular-nums">{icon}{value}</p>
      <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/70">{label}</p>
    </div>
  );
}

function PerformanceMetric({ label, value, tone = "neutral" }: { label: string; value: number; tone?: "neutral" | "emerald" | "rose" | "amber" }) {
  const styles = {
    neutral: "border-[#E5EBFA] bg-[#F5F8FF] text-neutral-950",
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-800",
    rose: "border-rose-200 bg-rose-50 text-rose-800",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
  };
  return (
    <div className={`rounded-2xl border p-3.5 ${styles[tone]}`}>
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="mt-0.5 text-[11px] font-semibold opacity-70">{label}</p>
    </div>
  );
}
