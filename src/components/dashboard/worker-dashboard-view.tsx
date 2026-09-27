import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  PhoneCall,
  Sparkles,
  Users,
} from "lucide-react";
import { getWorkerDashboard } from "@/lib/queries/worker-dashboard";
import { formatInZone } from "@/lib/timezone";

type Dashboard = Awaited<ReturnType<typeof getWorkerDashboard>>;

export function WorkerDashboardView({
  data,
  name,
  role,
  title,
  timezone,
}: {
  data: Dashboard;
  name: string;
  role: "TELECALLER" | "MEMBER";
  title?: string | null;
  timezone: string;
}) {
  const s = data.summary;
  const isTelecaller = role === "TELECALLER";
  const cards = [
    {
      label: "My open leads",
      value: s.open,
      note: "Currently assigned to you",
      icon: Users,
    },
    {
      label: "Overdue",
      value: s.overdue,
      note: "Follow-ups needing action",
      icon: AlertCircle,
      urgent: s.overdue > 0,
    },
    {
      label: "Due today",
      value: s.dueToday,
      note: "Scheduled follow-ups",
      icon: Clock3,
    },
    {
      label: isTelecaller ? "Calls completed" : "Stage work completed",
      value: isTelecaller ? s.callsInPeriod : s.movesInPeriod,
      note: isTelecaller
        ? `${s.connectedInPeriod} connected · ${data.period.label.toLowerCase()}`
        : `${data.period.label} · ${s.wonInPeriod} converted`,
      icon: isTelecaller ? PhoneCall : CheckCircle2,
    },
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
            {title || (isTelecaller ? "Telecaller" : "Business member")}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-neutral-950 sm:text-3xl">
            Good to see you, {name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-xs text-neutral-600">
            Your live queue, today&apos;s work and recent handoffs.
          </p>
        </div>
        <Link
          href="/dashboard/calls"
          className="inline-flex h-9 items-center gap-2 self-start rounded-lg bg-neutral-900 px-4 text-xs font-semibold text-white hover:bg-neutral-800"
        >
          Open my leads <ArrowRight className="size-3.5" />
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, note, icon: Icon, urgent }) => (
          <div
            key={label}
            className={`rounded-2xl border bg-white p-5 shadow-2xs ${urgent ? "border-rose-200" : "border-[#E2DFD8]"}`}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-neutral-500">{label}</p>
              <span
                className={`rounded-lg p-2 ${urgent ? "bg-rose-50 text-rose-600" : "bg-[#F4F1EA] text-neutral-700"}`}
              >
                <Icon className="size-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold tabular-nums text-neutral-950">
              {value}
            </p>
            <p className="mt-1 text-[11px] text-neutral-500">{note}</p>
          </div>
        ))}
      </div>
      <section className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-neutral-900">My performance</h2>
            <p className="mt-0.5 text-[11px] text-neutral-500">
              Completed activity and the health of leads currently assigned to you.
            </p>
          </div>
          <div className="flex rounded-lg border border-[#DEDAD2] bg-[#FAF8F5] p-1">
            {([
              ["today", "Today"],
              ["7d", "7 days"],
              ["month", "This month"],
            ] as const).map(([value, label]) => (
              <Link
                key={value}
                href={`/dashboard?period=${value}`}
                className={`rounded-md px-3 py-1.5 text-[11px] font-semibold ${data.period.value === value ? "bg-neutral-900 text-white shadow-sm" : "text-neutral-600 hover:text-neutral-900"}`}
              >
                {label}
              </Link>
            ))}
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
          <PerformanceMetric label="Calls" value={s.callsInPeriod} />
          <PerformanceMetric label="Connected" value={s.connectedInPeriod} />
          <PerformanceMetric label="Completed moves" value={s.movesInPeriod} />
          <PerformanceMetric label="Converted" value={s.wonInPeriod} tone="emerald" />
          <PerformanceMetric label="Hot" value={data.health.HOT} tone="rose" />
          <PerformanceMetric label="Warm" value={data.health.WARM} tone="amber" />
          <PerformanceMetric label="Cold / stale" value={data.health.COLD + data.health.STALE} />
        </div>
      </section>
      <div className="grid gap-6 xl:grid-cols-5">
        <section className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs xl:col-span-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-neutral-900">
                What needs attention
              </h2>
              <p className="mt-0.5 text-[11px] text-neutral-500">
                Sorted by urgency from your assigned queue.
              </p>
            </div>
            <Sparkles className="size-4 text-amber-500" />
          </div>
          <div className="mt-4 divide-y divide-[#F0EDE6]">
            {data.priority.map((lead) => (
              <Link
                key={lead.id}
                href={`/dashboard/calls/${lead.id}`}
                className="flex items-center gap-3 py-3 hover:bg-[#FAF8F5]"
              >
                <span className="size-2 rounded-full bg-amber-500" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-neutral-900">
                    {lead.name} · {lead.stageName}
                  </p>
                  <p className="truncate text-[10px] text-neutral-500">
                    {lead.pipelineName} · {lead.reason}
                  </p>
                </div>
                <ArrowRight className="size-3.5 text-neutral-400" />
              </Link>
            ))}
            {!data.priority.length && (
              <div className="py-10 text-center">
                <CheckCircle2 className="mx-auto size-6 text-emerald-500" />
                <p className="mt-2 text-xs font-semibold text-neutral-700">
                  Your priority queue is clear
                </p>
              </div>
            )}
          </div>
        </section>
        <section className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs xl:col-span-2">
          <h2 className="text-sm font-bold text-neutral-900">
            My workload by stage
          </h2>
          <p className="mt-0.5 text-[11px] text-neutral-500">
            Only open leads currently owned by you.
          </p>
          <div className="mt-5 space-y-4">
            {data.stages.map((stage) => (
              <div key={stage.name}>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="font-medium text-neutral-700">
                    {stage.name}
                  </span>
                  <span className="font-bold tabular-nums">{stage.count}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#EEEAE3]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(8, (stage.count / Math.max(1, s.open)) * 100)}%`,
                      backgroundColor: stage.color,
                    }}
                  />
                </div>
              </div>
            ))}
            {!data.stages.length && (
              <p className="py-10 text-center text-xs text-neutral-500">
                No open workload.
              </p>
            )}
          </div>
        </section>
      </div>
      <section className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
        <h2 className="text-sm font-bold text-neutral-900">
          Recent completed work
        </h2>
        <p className="mt-0.5 text-[11px] text-neutral-500">
          Handoffs stay visible after a lead leaves your queue.
        </p>
        <div className="mt-3 divide-y divide-[#F0EDE6]">
          {data.recentMoves.map((move) => (
            <div key={move.id} className="flex items-center gap-3 py-3">
              <CheckCircle2 className="size-4 text-emerald-600" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-neutral-900">
                  {move.leadName} moved to {move.toStageName}
                </p>
                <p className="text-[10px] text-neutral-500">
                  {move.toAssigneeName
                    ? `Handed to ${move.toAssigneeName} · `
                    : ""}
                  {formatInZone(new Date(move.createdAt), timezone)}
                </p>
              </div>
            </div>
          ))}
          {!data.recentMoves.length && (
            <p className="py-8 text-center text-xs text-neutral-500">
              No completed stage moves yet.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function PerformanceMetric({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: number;
  tone?: "neutral" | "emerald" | "rose" | "amber";
}) {
  const styles = {
    neutral: "border-[#ECE9E2] bg-[#FAF8F5] text-neutral-950",
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-800",
    rose: "border-rose-200 bg-rose-50 text-rose-800",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
  };
  return (
    <div className={`rounded-xl border p-3 ${styles[tone]}`}>
      <p className="text-xl font-extrabold tabular-nums">{value}</p>
      <p className="mt-0.5 text-[10px] font-semibold opacity-70">{label}</p>
    </div>
  );
}
