import type { Metadata } from "next"
import Link from "next/link"
import { Flame, Eye, PauseCircle, CalendarClock, MessageCircleWarning, MoonStar, UserX, Sparkles, ListChecks, type LucideIcon } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { getTodayLists, TODAY_LIMIT, type TodayLead } from "@/lib/queries/today"
import { formatWait } from "@/lib/lead-reply"
import { parseBusinessHours, isOpenAt, nextOpeningAt, describeOpening, summariseHours, formatClock } from "@/lib/business-hours"
import { AutoRefresh } from "@/components/leads/auto-refresh"
import { InterestBadge } from "@/components/leads/interest-badge"
import { INTEREST_LABEL } from "@/lib/journeys/interest-rules"
import { AvailabilityToggle } from "@/components/settings/availability-toggle"

export const metadata: Metadata = { title: "Today" }

type Row = { lead: TodayLead; detail: string; tone?: "urgent" | "late" | "normal"; note?: string }

const TONE = {
  late: "border-red-200 bg-red-50 text-red-700",
  urgent: "border-amber-200 bg-amber-50 text-amber-800",
  normal: "border-[#DCE3F5] bg-[#F5F8FF] text-neutral-700",
}

function Section({ title, hint, icon: Icon, rows, manager, empty }: { title: string; hint: string; icon: LucideIcon; rows: Row[]; manager: boolean; empty: string }) {
  return (
    <section className="rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
      <header className="flex items-start gap-3 border-b border-[#E5EBFA] px-5 py-4">
        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#E8EDFB] text-neutral-800">
          <Icon className="size-4" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-foreground">
            {title}{" "}
            <span className="ml-1 rounded-full bg-[#ECF1FF] px-2 py-0.5 text-[11px] font-semibold text-neutral-700">
              {rows.length}
              {rows.length >= TODAY_LIMIT ? "+" : ""}
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500">{hint}</p>
        </div>
      </header>
      {rows.length === 0 ? (
        <p className="px-5 py-4 text-xs text-neutral-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-[#EEF2FC]">
          {rows.map(({ lead, detail, tone = "normal", note }) => (
            <li key={lead.id}>
              <Link href={`/dashboard/calls/${lead.id}`} className="flex items-center justify-between gap-4 px-5 py-3 transition-colors hover:bg-[#F5F8FF]">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{lead.name ?? "Unnamed lead"}<InterestBadge level={lead.interestLevel} reason={lead.interestReason} className="ml-2 align-middle" /></p>
                  {note && <p className="mt-0.5 truncate text-xs font-medium text-red-700">{note}</p>}
                  <p className="mt-0.5 truncate text-xs text-neutral-500">
                    {lead.sourceName}
                    {lead.pipelineStage ? ` · ${lead.pipelineStage.name}` : " · waiting for a pipeline"}
                    {manager ? ` · ${lead.assignedTo?.name ?? "No owner"}` : ""}
                  </p>
                </div>
                <span className={`shrink-0 rounded-md border px-2 py-1 text-[11px] font-semibold ${TONE[tone]}`}>{detail}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default async function TodayPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { organization, user, membership } = await requireOrg()
  const managerRole = membership.role === "OWNER" || membership.role === "ADMIN"
  // An owner or admin can look at one person's list (from the Team board). It is the same list that person sees.
  const requested = (await searchParams).person
  const viewing = managerRole && typeof requested === "string" ? await prisma.membership.findFirst({ where: { organizationId: organization.id, userId: requested, role: { in: ["TELECALLER", "MEMBER"] } }, select: { userId: true, user: { select: { name: true } } } }) : null
  const manager = managerRole && !viewing
  const now = new Date()
  const lists = await getTodayLists({ organizationId: organization.id, userId: viewing?.userId ?? user.id, manager, now })
  const tz = organization.timezone
  const hours = parseBusinessHours(organization.businessHours)
  const open = isOpenAt(hours, tz, now)
  const opening = open ? null : nextOpeningAt(hours, tz, now)

  const waiting: Row[] = lists.waiting.map((lead) => {
    const waited = formatWait(now.getTime() - lead.awaitingReplySince!.getTime())
    const late = lead.replyDueAt ? lead.replyDueAt < now : false
    const due = !late && lead.replyDueAt ? ` · reply by ${formatClock(lead.replyDueAt, tz)}` : ""
    return {
      lead,
      detail: `${lead.arrivedWhileClosed ? "Overnight · " : ""}waiting ${waited}${late ? " · overdue" : due}`,
      tone: late ? "late" : lead.arrivedWhileClosed ? "urgent" : "normal",
    }
  })
  const keen: Row[] = lists.keen.map((lead) => ({ lead, detail: lead.interestLevel ? INTEREST_LABEL[lead.interestLevel] : "Interested", tone: lead.interestLevel === "VERY_INTERESTED" ? "late" as const : "urgent" as const, note: lead.interestReason ?? undefined }))
  const interested: Row[] = lists.interested.map((lead) => ({ lead, detail: `looked ${formatWait(now.getTime() - lead.lastEngagedAt!.getTime())} ago`, tone: "urgent" as const }))
  const onHold: Row[] = lists.onHold.map((lead) => ({ lead, detail: "automation on hold" }))
  const followUps: Row[] = lists.followUps.map((lead) => {
    const overdueBy = now.getTime() - lead.nextFollowUpAt!.getTime()
    return { lead, detail: `due ${formatWait(overdueBy)} ago`, tone: overdueBy > 86_400_000 ? "late" : "normal" }
  })
  const untouched: Row[] = lists.untouched.map((lead) => ({ lead, detail: `new · ${formatWait(now.getTime() - lead.receivedAt.getTime())} ago` }))
  const noNextStep: Row[] = lists.noNextStep.map((lead) => ({ lead, detail: `last spoke ${formatWait(now.getTime() - lead.lastContactedAt!.getTime())} ago` }))
  const unowned: Row[] = lists.unowned.map((lead) => ({ lead, detail: `${formatWait(now.getTime() - lead.receivedAt.getTime())} without an owner`, tone: "late" }))
  const total = keen.length + waiting.length + interested.length + onHold.length + followUps.length + untouched.length + noNextStep.length + unowned.length

  return (
    <div className="max-w-4xl space-y-6">
      <AutoRefresh />
      <div className="flex flex-col gap-3 border-b border-[#DDE5F7] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Today</h1>
          <p className="mt-1 text-xs text-neutral-600 sm:text-sm">
            {viewing ? `This is ${viewing.user.name}'s list, as they see it.` : manager ? "Everything the team needs to do, in the order to do it." : "Work through this list from the top. Customers who wrote to you come first."}
          </p>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-[#DCE3F5] bg-[#ECF1FF] px-2.5 py-1 text-[11px] font-semibold text-neutral-700">
            {open ? "We are open now" : opening ? `Closed. Opens ${describeOpening(opening, now, tz)}` : "Closed"}
            {hours ? ` · ${summariseHours(hours)}` : ""}
          </p>
        </div>
        {!managerRole && <AvailabilityToggle userId={user.id} available={membership.availableForLeads} />}
      </div>

      {total === 0 && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 px-5 py-6 text-center">
          <p className="text-sm font-bold text-emerald-800">Nothing is waiting.</p>
          <p className="mt-1 text-xs text-emerald-700">Every customer has been answered and every lead has a next step.</p>
        </div>
      )}

      {keen.length > 0 && <Section title="Very interested — call these first" hint="A journey saw these people click your links again and again. They are the most likely to buy, so they come before everything else." icon={Flame} rows={keen} manager={manager} empty="" />}
      {manager && <Section title="Nobody owns these" hint="New leads should get an owner at once. These had nobody available to take them." icon={UserX} rows={unowned} manager={manager} empty="Every open lead has an owner." />}
      <Section title="Customers waiting for a reply" hint="They wrote to you and nobody has answered. Messages that came in while we were closed are first." icon={manager ? MessageCircleWarning : MoonStar} rows={waiting} manager={manager} empty="Nobody is waiting for a reply." />
      <Section title="Looked at what you sent" hint="They opened a product page or file you sent, or browsed your website, and nobody has spoken to them since. A good moment to call." icon={Eye} rows={interested} manager={manager} empty="Nobody has opened a link lately." />
      <Section title="Automatic messages on hold" hint="You took over these leads and their automatic messages have been paused for a couple of days. Open each one and resume or stop them." icon={PauseCircle} rows={onHold} manager={manager} empty="Nothing is on hold." />
      <Section title="Follow-ups due" hint="You said you would get back to these people by now." icon={CalendarClock} rows={followUps} manager={manager} empty="No follow-ups are due." />
      <Section title="New and not yet contacted" hint="Nobody has spoken to these people yet." icon={Sparkles} rows={untouched} manager={manager} empty="Everyone new has been contacted." />
      <Section title="No next step set" hint="Spoken to, but no follow-up date. Open each one and set what happens next." icon={ListChecks} rows={noNextStep} manager={manager} empty="Every lead has a next step." />
    </div>
  )
}
