import Link from "next/link"
import { format } from "date-fns"
import { ArrowLeft } from "lucide-react"
import { JourneyCardActions } from "@/components/journeys/journey-card-actions"
import { JourneyStatusBadge } from "@/components/journeys/journey-status-badge"
import { HoldSetting } from "@/components/journeys/hold-setting"
import { holdsOnContact } from "@/lib/journeys/hold-setting"

export function JourneyHeader({ journey, active }: {
  journey: { id: string; name: string; description: string | null; status: string; createdAt: Date; settings?: unknown; createdBy: { name: string } | null }
  active: "builder" | "activity"
}) {
  const tab = (href: string, label: string, on: boolean) => <Link href={href} aria-current={on ? "page" : undefined} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${on ? "bg-brand text-white" : "text-neutral-600 hover:bg-[#ECF1FF]"}`}>{label}</Link>
  return <>
    <Link href="/dashboard/journeys" className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-foreground"><ArrowLeft className="size-3.5" />Journeys</Link>
    <div className="flex flex-col gap-4 border-b border-[#DDE5F7] pb-5 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3"><h1 className="truncate text-3xl font-extrabold tracking-tight text-foreground">{journey.name}</h1><JourneyStatusBadge status={journey.status} /></div>
        {journey.description && <p className="mt-1 text-sm text-neutral-600">{journey.description}</p>}
        <p className="mt-2 text-[11px] text-neutral-500">Created {format(journey.createdAt, "d MMM yyyy")}{journey.createdBy ? ` by ${journey.createdBy.name}` : ""}</p>
        <HoldSetting journeyId={journey.id} initial={holdsOnContact(journey.settings)} />
        <nav aria-label="Journey sections" className="mt-4 flex gap-1">{tab(`/dashboard/journeys/${journey.id}`, "Builder", active === "builder")}{tab(`/dashboard/journeys/${journey.id}/activity`, "Activity", active === "activity")}</nav>
      </div>
      <JourneyCardActions journey={{ id: journey.id, name: journey.name, description: journey.description, status: journey.status }} redirectOnDelete="/dashboard/journeys" />
    </div>
  </>
}
