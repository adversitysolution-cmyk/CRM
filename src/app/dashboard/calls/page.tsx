import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AlertCircle, CalendarClock, Sparkles, ListChecks, CheckCircle2, PhoneCall } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { getTelecallerDashboard } from "@/lib/queries/calls"
import { QueueSection } from "@/components/calls/queue-section"
import { EmptyState } from "@/components/empty-state"
import { StatCard } from "@/components/stat-card"

export const metadata: Metadata = { title: "My Calls" }

/** This is the telecaller's own workspace — everyone else manages leads (stage, assignment) from /dashboard/leads. */
export default async function CallsQueuePage() {
    const { organization, user, membership } = await requireOrg()
    if (membership.role !== "TELECALLER") redirect("/dashboard/leads")

    const { overdue, upcoming, newLeads, inProgress, closed } = await getTelecallerDashboard(
        organization.id,
        user.id
    )

    const totalOpen = overdue.length + upcoming.length + newLeads.length + inProgress.length

    return (
        <div className="space-y-8">
            <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">My Call Queue</h1>
                <p className="mt-1 text-xs sm:text-sm text-neutral-600">
                    Work through this top to bottom — overdue follow-ups first, then new leads, then everything else open.
                </p>
            </div>

            {totalOpen === 0 && closed.length === 0 ? (
                <EmptyState
                    icon={PhoneCall}
                    title="No leads in your queue"
                    description="You're all caught up. New leads are assigned to you automatically as they come in."
                />
            ) : (
                <>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <StatCard label="Overdue" value={overdue.length} icon={AlertCircle} />
                        <StatCard label="Upcoming follow-ups" value={upcoming.length} icon={CalendarClock} />
                        <StatCard label="New, uncontacted" value={newLeads.length} icon={Sparkles} />
                        <StatCard label="In progress" value={inProgress.length} icon={ListChecks} />
                    </div>

                    <QueueSection
                        title="Overdue"
                        description="These were due already — call these first."
                        icon={AlertCircle}
                        accent="red"
                        leads={overdue}
                        overdue
                    />

                    <QueueSection
                        title="Upcoming follow-ups"
                        description="Scheduled for later — nothing to do yet."
                        icon={CalendarClock}
                        accent="violet"
                        leads={upcoming}
                    />

                    <QueueSection
                        title="New leads"
                        description="Not contacted yet."
                        icon={Sparkles}
                        leads={newLeads}
                    />

                    <QueueSection
                        title="In progress"
                        description="Attempted or contacted, no follow-up scheduled yet — decide the next step."
                        icon={ListChecks}
                        leads={inProgress}
                    />

                    {closed.length > 0 && (
                        <details className="group">
                            <summary className="flex cursor-pointer list-none items-center gap-2.5 text-sm font-bold text-neutral-500 hover:text-neutral-700">
                                <div className="flex size-7 items-center justify-center rounded-lg border border-[#ECE9E2] bg-[#FAF8F5] text-neutral-500">
                                    <CheckCircle2 className="size-3.5" />
                                </div>
                                Closed ({closed.length})
                                <span className="text-[11px] font-normal text-neutral-400 group-open:hidden">— click to show</span>
                            </summary>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {closed.map((lead) => (
                                    <a
                                        key={lead.id}
                                        href={`/dashboard/calls/${lead.id}`}
                                        className="flex flex-col gap-2 rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-4 opacity-70 transition-opacity hover:opacity-100"
                                    >
                                        <p className="truncate text-sm font-semibold text-neutral-700">{lead.name ?? "Unnamed lead"}</p>
                                        <p className="text-[11px] text-neutral-500">{lead.sourceName}</p>
                                    </a>
                                ))}
                            </div>
                        </details>
                    )}
                </>
            )}
        </div>
    )
}
