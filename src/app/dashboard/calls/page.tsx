import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { PhoneCall } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { getTelecallerDashboard } from "@/lib/queries/calls"
import { LeadQueueTable, type QueueLeadRow } from "@/components/calls/lead-queue-table"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "My Calls" }

const TABS = [
    { key: "new", label: "New" },
    { key: "followup", label: "Follow-up" },
    { key: "all", label: "All" },
] as const

type TabKey = (typeof TABS)[number]["key"]

function toRow(lead: {
    id: string
    name: string | null
    email: string | null
    phone: string | null
    sourceName: string
    stage: string
    receivedAt: Date
    nextFollowUpAt: Date | null
    pipeline: { name: string } | null
    pipelineStage: { name: string; color: string } | null
}): QueueLeadRow {
    return {
        id: lead.id,
        name: lead.name,
        email: lead.email,
        phone: lead.phone,
        sourceName: lead.sourceName,
        stage: lead.stage,
        pipelineName: lead.pipeline?.name ?? null,
        pipelineStage: lead.pipelineStage,
        receivedAt: lead.receivedAt,
        nextFollowUpAt: lead.nextFollowUpAt,
    }
}

/**
 * This is an individual worker's own workspace — Telecaller or Member, both
 * of whom can be the assignedToId on a lead now (a Member typically via a
 * stage's auto-handoff, see moveLeadStage). Everyone else manages leads
 * (stage, assignment) from /dashboard/leads.
 */
export default async function CallsQueuePage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
    const { organization, user, membership } = await requireOrg()
    const isTelecaller = membership.role === "TELECALLER"
    if (!isTelecaller && membership.role !== "MEMBER") redirect("/dashboard/leads")

    const params = await searchParams
    const requestedTab = typeof params.tab === "string" ? params.tab : "new"
    const tab: TabKey = TABS.some((t) => t.key === requestedTab) ? (requestedTab as TabKey) : "new"

    const { overdue, upcoming, newLeads, inProgress, closed, all } = await getTelecallerDashboard(
        organization.id,
        user.id
    )

    const totalOpen = overdue.length + upcoming.length + newLeads.length + inProgress.length
    const followUp = [...overdue, ...upcoming]

    const tabCounts: Record<TabKey, number> = {
        new: newLeads.length,
        followup: followUp.length,
        all: all.length,
    }

    const rows: QueueLeadRow[] =
        tab === "new" ? newLeads.map(toRow) : tab === "followup" ? followUp.map(toRow) : all.map(toRow)

    const emptyText =
        tab === "new"
            ? "No new leads waiting — you're caught up."
            : tab === "followup"
                ? "No follow-ups due. Nothing scheduled needs attention yet."
                : "No leads assigned to you yet."

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">
                    {isTelecaller ? "My Call Queue" : "My Leads"}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-neutral-600">
                    {isTelecaller
                        ? "New leads first, then follow-ups due — an admin assigns leads to you from the Leads page."
                        : "Leads handed to you — either an admin assigned them directly, or a stage auto-handed one off to you."}
                </p>
            </div>

            {totalOpen === 0 && closed.length === 0 ? (
                <EmptyState
                    icon={PhoneCall}
                    title="No leads in your queue"
                    description="An admin assigns leads to telecallers from the Leads page — check back once you've been assigned some."
                />
            ) : (
                <>
                    <div className="flex items-center gap-1 border-b border-[#ECE9E2]">
                        {TABS.map((t) => {
                            const active = t.key === tab
                            return (
                                <Link
                                    key={t.key}
                                    href={t.key === "new" ? "/dashboard/calls" : `/dashboard/calls?tab=${t.key}`}
                                    className={`relative flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold transition-colors ${active ? "text-neutral-900" : "text-neutral-500 hover:text-neutral-700"
                                        }`}
                                >
                                    {t.label}
                                    <span
                                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${active ? "bg-neutral-900 text-white" : "bg-[#F0EDE6] text-neutral-500"
                                            }`}
                                    >
                                        {tabCounts[t.key]}
                                    </span>
                                    {active && <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-neutral-900" />}
                                </Link>
                            )
                        })}
                    </div>

                    <LeadQueueTable leads={rows} showFollowUp={tab === "followup"} emptyText={emptyText} />
                </>
            )}
        </div>
    )
}
