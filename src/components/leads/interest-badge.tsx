import { Flame } from "lucide-react"
import { INTEREST_LABEL, type InterestLevel } from "@/lib/journeys/interest-rules"

/** The small tag shown next to a lead's name. The reason (how we know) appears on hover and in InterestReason. */
export function InterestBadge({ level, reason, className = "" }: { level: InterestLevel | null | undefined; reason?: string | null; className?: string }) {
  if (!level) return null
  const very = level === "VERY_INTERESTED"
  return (
    <span
      title={reason || INTEREST_LABEL[level]}
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${very ? "border-red-200 bg-red-50 text-red-700" : "border-blue-200 bg-blue-50 text-blue-800"} ${className}`}
    >
      <Flame aria-hidden className="size-3" />
      {INTEREST_LABEL[level]}
    </span>
  )
}

/** A full line for the lead and call pages: the level and how we came to know it. */
export function InterestReason({ level, reason, at }: { level: InterestLevel | null | undefined; reason?: string | null; at?: Date | string | null }) {
  if (!level) return null
  const very = level === "VERY_INTERESTED"
  const when = at ? new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : null
  return (
    <div role="note" className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm ${very ? "border-red-200 bg-red-50 text-red-900" : "border-blue-200 bg-blue-50 text-blue-900"}`}>
      <Flame aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">
        <p className="font-semibold">{INTEREST_LABEL[level]}{very ? " — call them first" : ""}</p>
        {reason && <p className="mt-0.5 text-xs leading-relaxed opacity-90">{reason}</p>}
        {when && <p className="mt-1 text-[11px] opacity-70">Flagged {when}</p>}
      </div>
    </div>
  )
}
