import { CheckCircle2, CircleAlert, CircleHelp, CircleX } from "lucide-react"
import type { Readiness, CheckState } from "@/lib/whatsapp/readiness"

const ICON: Record<CheckState, { icon: typeof CheckCircle2; style: string }> = {
  ok: { icon: CheckCircle2, style: "text-emerald-600" },
  warn: { icon: CircleAlert, style: "text-amber-600" },
  blocked: { icon: CircleX, style: "text-red-600" },
  unknown: { icon: CircleHelp, style: "text-neutral-400" },
}
const SUMMARY = {
  ready: { text: "Ready to send", style: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  attention: { text: "Ready, with things to watch", style: "border-amber-200 bg-amber-50 text-amber-800" },
  blocked: { text: "Needs fixing before it can send", style: "border-red-200 bg-red-50 text-red-700" },
  unchecked: { text: "Not checked with Meta yet", style: "border-neutral-200 bg-neutral-50 text-neutral-600" },
} as const

/** What Meta says about one number, in the order a person would fix it. Collapsed by default; the summary shows without opening it. */
export function NumberReadiness({ readiness, checkedText }: { readiness: Readiness; checkedText: string }) {
  const summary = SUMMARY[readiness.level]
  return (
    <details className="mt-3 rounded-xl border border-[#E5EBFA] bg-[#F8FAFF] p-3 text-xs" open={readiness.level === "blocked"}>
      <summary className="flex cursor-pointer flex-wrap items-center gap-2">
        <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${summary.style}`}>{summary.text}</span>
        <span className="text-neutral-600">{readiness.level === "unchecked" ? "Press Check with Meta." : `Daily limit: ${readiness.dailyLimitText}.`}</span>
        <span className="ml-auto text-[10px] text-neutral-400">{checkedText}</span>
      </summary>
      {readiness.checks.length > 0 && (
        <ul className="mt-3 space-y-2">
          {readiness.checks.map((check) => {
            const { icon: Icon, style } = ICON[check.state]
            return (
              <li key={check.key} className="flex items-start gap-2">
                <Icon className={`mt-0.5 size-3.5 shrink-0 ${style}`} />
                <div><p className="font-semibold text-foreground">{check.label}</p><p className="text-neutral-600">{check.detail}</p></div>
              </li>
            )
          })}
        </ul>
      )}
    </details>
  )
}
