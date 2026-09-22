import type { LucideIcon } from "lucide-react"
import { LeadCard, type QueueLeadCard } from "@/components/calls/lead-card"

export function QueueSection({
    title,
    description,
    icon: Icon,
    accent = "neutral",
    leads,
    overdue = false,
    emptyText,
}: {
    title: string
    description?: string
    icon: LucideIcon
    accent?: "red" | "neutral" | "violet"
    leads: QueueLeadCard[]
    overdue?: boolean
    emptyText?: string
}) {
    if (leads.length === 0 && !emptyText) return null

    const accentStyle =
        accent === "red"
            ? "bg-red-50 text-red-600 border-red-100"
            : accent === "violet"
                ? "bg-violet-50 text-violet-600 border-violet-100"
                : "bg-[#F4F1EB] text-neutral-700 border-[#ECE9E2]"

    return (
        <section className="space-y-3">
            <div className="flex items-center gap-2.5">
                <div className={`flex size-7 items-center justify-center rounded-lg border ${accentStyle}`}>
                    <Icon className="size-3.5" />
                </div>
                <div>
                    <h2 className="text-sm font-bold text-neutral-900">
                        {title} <span className="text-neutral-400 font-medium">({leads.length})</span>
                    </h2>
                    {description && <p className="text-[11px] text-neutral-500">{description}</p>}
                </div>
            </div>

            {leads.length === 0 ? (
                <p className="text-xs text-neutral-400 pl-9.5">{emptyText}</p>
            ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {leads.map((lead) => (
                        <LeadCard key={lead.id} lead={lead} overdue={overdue} />
                    ))}
                </div>
            )}
        </section>
    )
}
