import Link from "next/link"
import { Clock, ArrowUpRight, AlertCircle } from "lucide-react"
import { StageBadge } from "@/components/calls/stage-badge"
import { formatDistanceToNow } from "date-fns"

export type QueueLeadCard = {
    id: string
    name: string | null
    email: string | null
    stage: string
    sourceName: string
    nextFollowUpAt: Date | null
    receivedAt: Date
}

export function LeadCard({ lead, overdue = false }: { lead: QueueLeadCard; overdue?: boolean }) {
    return (
        <Link
            href={`/dashboard/calls/${lead.id}`}
            className={`group flex flex-col gap-2.5 rounded-xl border bg-white p-4 shadow-2xs transition-all hover:shadow-sm ${overdue ? "border-red-200 hover:border-red-300" : "border-[#E2DFD8] hover:border-neutral-300"
                }`}
        >
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-neutral-900">{lead.name ?? "Unnamed lead"}</p>
                    <p className="truncate text-[11px] text-neutral-500 font-mono">{lead.email ?? "No email on file"}</p>
                </div>
                <ArrowUpRight className="size-3.5 shrink-0 text-neutral-300 transition-colors group-hover:text-neutral-600" />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
                <StageBadge stage={lead.stage} />
                <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-2 py-0.5 text-[10px] font-medium text-neutral-700">
                    {lead.sourceName}
                </span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
                {lead.nextFollowUpAt ? (
                    <span className={`flex items-center gap-1 font-medium ${overdue ? "text-red-600" : "text-neutral-600"}`}>
                        {overdue ? <AlertCircle className="size-3" /> : <Clock className="size-3" />}
                        {overdue ? "Was due" : "Due"} {formatDistanceToNow(lead.nextFollowUpAt, { addSuffix: true })}
                    </span>
                ) : (
                    <span className="text-neutral-400">Received {formatDistanceToNow(lead.receivedAt, { addSuffix: true })}</span>
                )}
            </div>
        </Link>
    )
}
