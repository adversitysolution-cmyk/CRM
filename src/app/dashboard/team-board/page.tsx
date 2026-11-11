import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { formatDistanceToNow } from "date-fns"
import { AlertTriangle, MoonStar, PauseCircle, UserX, MessageCircleWarning, ArrowUpRight, CheckCircle2 } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { getTeamBoard, type BoardPerson } from "@/lib/queries/team-board"
import { formatWait } from "@/lib/lead-reply"
import { AutoRefresh } from "@/components/leads/auto-refresh"

export const metadata: Metadata = { title: "Team board" }
export const dynamic = "force-dynamic"

const QUIET_AFTER_MS = 24 * 3_600_000

function Stat({ label, value, tone }: { label: string; value: number; tone?: "bad" | "warn" }) {
  return (
    <div className="rounded-xl bg-[#F5F8FF] px-3 py-2">
      <p className={`text-lg font-extrabold tabular-nums ${tone === "bad" && value > 0 ? "text-red-600" : tone === "warn" && value > 0 ? "text-amber-700" : "text-foreground"}`}>{value}</p>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">{label}</p>
    </div>
  )
}

function PersonCard({ person, now }: { person: BoardPerson; now: Date }) {
  const quiet = person.active && person.open > 0 && (!person.lastActiveAt || now.getTime() - person.lastActiveAt.getTime() > QUIET_AFTER_MS)
  const status = !person.active ? { text: "Disabled", style: "border-neutral-200 bg-neutral-50 text-neutral-600" } : person.available ? { text: "Taking new leads", style: "border-emerald-200 bg-emerald-50 text-emerald-700" } : { text: "Away", style: "border-amber-200 bg-amber-50 text-amber-800" }
  return (
    <div className={`rounded-2xl border bg-white p-5 shadow-2xs ${person.late > 0 ? "border-red-200" : "border-[#DCE3F5]"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-foreground">{person.name}</p>
          <p className="text-[11px] text-neutral-500">{person.title ?? (person.role === "MEMBER" ? "Team member" : "Telecaller")}</p>
        </div>
        <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${status.style}`}>{status.text}</span>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Stat label="Open" value={person.open} />
        <Stat label="Waiting" value={person.waiting} tone="warn" />
        <Stat label="Late" value={person.late} tone="bad" />
        <Stat label="Follow-ups" value={person.followUpsDue} tone="warn" />
        <Stat label="New" value={person.untouched} tone="warn" />
        <Stat label="No next step" value={person.noNextStep} tone="warn" />
      </div>
      <div className="mt-3 space-y-1 text-[11px] text-neutral-600">
        {person.oldestWaitingSince && <p>Longest wait: <strong>{formatWait(now.getTime() - person.oldestWaitingSince.getTime())}</strong></p>}
        {person.onHold > 0 && <p className="flex items-center gap-1"><PauseCircle className="size-3" /> {person.onHold} with automatic messages on hold</p>}
        <p className={quiet ? "font-semibold text-red-600" : ""}>
          {person.lastActiveAt ? `Last active ${formatDistanceToNow(person.lastActiveAt, { addSuffix: true })}` : "No calls or messages yet"}
          {quiet ? " · has open leads but has gone quiet" : ""}
        </p>
      </div>
      <div className="mt-4 flex gap-2">
        <Link href={`/dashboard/today?person=${person.userId}`} className="inline-flex h-8 flex-1 items-center justify-center rounded-lg bg-brand text-xs font-semibold text-white hover:bg-brand-700">Their list</Link>
        <Link href={`/dashboard/operations?member=${person.userId}`} className="inline-flex h-8 flex-1 items-center justify-center rounded-lg border border-[#C7D1EE] text-xs font-semibold text-neutral-700 hover:bg-[#ECF1FF]">Performance</Link>
      </div>
    </div>
  )
}

export default async function TeamBoardPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const now = new Date()
  const board = await getTeamBoard(organization.id, now)
  const { totals } = board
  const strip: { label: string; value: number; icon: typeof UserX; bad: boolean; href: string }[] = [
    { label: "Nobody owns", value: totals.unowned, icon: UserX, bad: totals.unowned > 0, href: "/dashboard/today" },
    { label: "Customers waiting", value: totals.waiting, icon: MessageCircleWarning, bad: false, href: "/dashboard/today" },
    { label: "Past the deadline", value: totals.late, icon: AlertTriangle, bad: totals.late > 0, href: "/dashboard/today" },
    { label: "Wrote overnight", value: totals.overnight, icon: MoonStar, bad: false, href: "/dashboard/today" },
    { label: "Automation on hold", value: totals.onHold, icon: PauseCircle, bad: false, href: "/dashboard/today" },
  ]
  return (
    <div className="max-w-6xl space-y-6 pb-10">
      <AutoRefresh />
      <div className="border-b border-[#DDE5F7] pb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Team board</h1>
        <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">
          What everyone is working on right now, who has customers waiting, and who has gone quiet. It refreshes by itself. For results over a period, open Performance.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {strip.map(({ label, value, icon: Icon, bad, href }) => (
          <Link key={label} href={href} className={`rounded-2xl border bg-white p-4 shadow-2xs transition-colors hover:bg-[#F5F8FF] ${bad ? "border-red-200" : "border-[#DCE3F5]"}`}>
            <div className="flex items-center justify-between"><p className="text-[11px] font-semibold text-neutral-500">{label}</p><Icon className={`size-4 ${bad ? "text-red-600" : "text-neutral-400"}`} /></div>
            <p className={`mt-2 text-3xl font-extrabold tabular-nums ${bad ? "text-red-600" : "text-foreground"}`}>{value}</p>
          </Link>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
        <div className="p-5 pb-3">
          <h2 className="text-sm font-bold text-foreground">Waiting the longest</h2>
          <p className="mt-0.5 text-[11px] text-neutral-500">Customers who wrote and have not been answered, oldest first.</p>
        </div>
        {board.longestWaiting.length === 0 ? (
          <div className="py-8 text-center"><CheckCircle2 className="mx-auto size-6 text-emerald-500" /><p className="mt-2 text-xs font-semibold text-neutral-700">Every customer has been answered</p></div>
        ) : (
          <div className="divide-y divide-[#E9EEFC]">
            {board.longestWaiting.map((lead) => (
              <Link key={lead.id} href={`/dashboard/calls/${lead.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-[#F5F8FF]">
                <span className={`size-2 shrink-0 rounded-full ${lead.late ? "bg-red-500" : "bg-amber-500"}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-foreground">{lead.name ?? "Unnamed lead"}</p>
                  <p className="truncate text-[10px] text-neutral-500">{lead.owner ?? "Nobody owns this"}{lead.overnight ? " · wrote overnight" : ""}</p>
                </div>
                <span className={`shrink-0 text-[11px] font-semibold ${lead.late ? "text-red-600" : "text-neutral-700"}`}>waiting {formatWait(now.getTime() - lead.since.getTime())}</span>
                <ArrowUpRight className="size-3.5 shrink-0 text-neutral-400" />
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {board.people.map((person) => <PersonCard key={person.userId} person={person} now={now} />)}
        {board.people.length === 0 && <p className="rounded-2xl border border-dashed border-[#C7D1EE] p-8 text-center text-xs text-neutral-500 md:col-span-2 xl:col-span-3">No telecallers or team members yet. Add them on the My team page.</p>}
      </div>
    </div>
  )
}
