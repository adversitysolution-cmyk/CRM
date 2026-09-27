import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { PhoneCall } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { getWorkerStageQueue } from "@/lib/queries/calls"
import { LeadQueueTable, type QueueLeadRow } from "@/components/calls/lead-queue-table"
import { EmptyState } from "@/components/empty-state"
import type { LeadHealth } from "@/lib/lead-health"
import { AutoRefresh } from "@/components/leads/auto-refresh"

export const metadata: Metadata = { title: "My Leads" }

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
    health: LeadHealth
    healthReason: string
    score: number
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
        health: lead.health,
        healthReason: lead.healthReason,
        score: lead.score,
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
    const workerRole: "TELECALLER" | "MEMBER" = membership.role === "TELECALLER" ? "TELECALLER" : "MEMBER"

    const params = await searchParams
    const { leads, stages } = await getWorkerStageQueue(
        organization.id,
        user.id,
        membership.id,
        workerRole,
    )
    const requestedStage = typeof params.stage === "string" ? params.stage : null
    const firstStageWithLead = stages.find((stage) => leads.some((lead) => lead.stageId === stage.id))
    const activeStageId = requestedStage === "all"
        ? "all"
        : stages.some((stage) => stage.id === requestedStage)
            ? requestedStage!
            : firstStageWithLead?.id ?? stages[0]?.id ?? "all"
    const rows = (activeStageId === "all" ? leads : leads.filter((lead) => lead.stageId === activeStageId)).map(toRow)
    const moved = params.moved === "1"
    const movedStage = typeof params.to === "string" ? params.to : null
    const movedOwner = typeof params.owner === "string" ? params.owner : null

    return (
        <div className="space-y-6">
            <AutoRefresh intervalMs={10_000} />
            <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">
                    {isTelecaller ? "My Call Queue" : "My Leads"}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-neutral-600">
                    {isTelecaller
                        ? "New leads first, then follow-ups due — an admin assigns leads to you from the Leads page."
                        : "Leads handed to you automatically when a pipeline enters a stage handled by your business team."}
                </p>
            </div>

            {moved && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                    Call logged. Lead moved to {movedStage ?? "the next stage"}{movedOwner ? ` and handed to ${movedOwner}` : ""}.
                </div>
            )}

            {leads.length === 0 ? (
                <EmptyState
                    icon={PhoneCall}
                    title="No leads in your queue"
                    description={isTelecaller
                        ? "An admin assigns leads to telecallers from the Leads page — check back once you've been assigned some."
                        : "A lead will appear here when it enters a pipeline stage handled by your business team."}
                />
            ) : (
                <>
                    <div className="flex flex-wrap items-center gap-1 border-b border-[#ECE9E2]">
                        {stages.map((stage) => {
                            const active = stage.id === activeStageId
                            const sameNameCount = stages.filter((item) => item.name === stage.name).length
                            const label = sameNameCount > 1 ? `${stage.pipeline.name} · ${stage.name}` : stage.name
                            const count = leads.filter((lead) => lead.stageId === stage.id).length
                            return (
                                <Link
                                    key={stage.id}
                                    href={`/dashboard/calls?stage=${stage.id}`}
                                    className={`relative flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold transition-colors ${active ? "text-neutral-900" : "text-neutral-500 hover:text-neutral-700"
                                        }`}
                                >
                                    {label}
                                    <span
                                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${active ? "bg-neutral-900 text-white" : "bg-[#F0EDE6] text-neutral-500"
                                            }`}
                                    >
                                        {count}
                                    </span>
                                    {active && <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-neutral-900" />}
                                </Link>
                            )
                        })}
                        <Link href="/dashboard/calls?stage=all" className={`relative flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold ${activeStageId === "all" ? "text-neutral-900" : "text-neutral-500 hover:text-neutral-700"}`}>
                            All <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${activeStageId === "all" ? "bg-neutral-900 text-white" : "bg-[#F0EDE6] text-neutral-500"}`}>{leads.length}</span>
                            {activeStageId === "all" && <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-neutral-900" />}
                        </Link>
                    </div>

                    <LeadQueueTable leads={rows} emptyText="No leads are assigned to you in this stage." />
                </>
            )}
        </div>
    )
}
