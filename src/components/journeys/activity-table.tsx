"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { format } from "date-fns"
import { History, Loader2, RotateCcw, UserMinus } from "lucide-react"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { EXIT_REASON_LABEL } from "@/lib/journeys/stats-types"
import { getEnrollmentTimelineAction, removeFromJourney, retryEnrollment } from "@/actions/journey-monitor"

type Row = {
  id: string; status: string; stepLabel: string | null; enrolledAt: string; nextRunAt: string | null; completedAt: string | null
  exitReason: string | null; lastError: string | null; lead: { name: string | null; email: string | null }
}
type Timeline = NonNullable<Awaited<ReturnType<typeof getEnrollmentTimelineAction>>>

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: "bg-sky-50 text-sky-800", WAITING: "bg-amber-50 text-amber-800", COMPLETED: "bg-emerald-50 text-emerald-800",
  EXITED: "bg-neutral-100 text-neutral-700", FAILED: "bg-red-50 text-red-800", ON_HOLD: "bg-amber-50 text-amber-800",
}
const DOT: Record<string, string> = { ok: "bg-emerald-500", warn: "bg-amber-500", bad: "bg-red-500", info: "bg-neutral-400" }

export function ActivityTable({ rows, total }: { rows: Row[]; total: number }) {
  const router = useRouter()
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [timeline, setTimeline] = React.useState<Timeline | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [pending, startTransition] = React.useTransition()

  React.useEffect(() => {
    if (!openId) { setTimeline(null); return }
    let active = true
    setLoading(true)
    getEnrollmentTimelineAction(openId).then((result) => { if (active) setTimeline(result) }).catch(() => { if (active) toast.error("Could not load the timeline") }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [openId])

  function act(id: string, run: () => Promise<{ ok: boolean; message?: string }>, success: string) {
    startTransition(async () => {
      const result = await run()
      if (result.ok) { toast.success(success); router.refresh(); if (openId === id) setOpenId(null) } else toast.error(result.message ?? "Something went wrong")
    })
  }
  const when = (iso: string) => format(new Date(iso), "d MMM, h:mm a")
  const unknown = timeline?.unknownDelivery && timeline.enrollment.status === "FAILED"

  return <>
    {rows.length ? <div className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs"><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-xs"><thead className="border-b border-[#E6ECFB] bg-[#F8FAFF] text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="px-4 py-3 font-semibold">Lead</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 font-semibold">Current step</th><th className="px-4 py-3 font-semibold">Joined</th><th className="px-4 py-3 text-right font-semibold">Actions</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id} className="border-b border-[#E9EEFC] last:border-0 hover:bg-[#F8FAFF]">
      <td className="px-4 py-3"><span className="block font-semibold text-foreground">{row.lead.name ?? "Unnamed lead"}</span><span className="text-neutral-500">{row.lead.email}</span></td>
      <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[row.status] ?? ""}`}>{row.status === "ON_HOLD" ? "On hold" : row.status.charAt(0) + row.status.slice(1).toLowerCase()}</span>{row.status === "EXITED" && row.exitReason && <span className="mt-1 block text-[11px] text-neutral-500">{EXIT_REASON_LABEL[row.exitReason] ?? row.exitReason.replaceAll("_", " ")}</span>}{row.status === "FAILED" && row.lastError && <span className="mt-1 block max-w-[220px] truncate text-[11px] text-red-700" title={row.lastError}>{row.lastError}</span>}</td>
      <td className="px-4 py-3 text-neutral-700">{["ACTIVE", "WAITING", "FAILED"].includes(row.status) ? row.stepLabel ?? "—" : "—"}{row.status === "WAITING" && row.nextRunAt && <span className="block text-[11px] text-neutral-500">until {when(row.nextRunAt)}</span>}</td>
      <td className="px-4 py-3 text-neutral-600">{when(row.enrolledAt)}</td>
      <td className="px-4 py-3"><div className="flex justify-end gap-1.5"><Button type="button" variant="outline" size="sm" className="h-8 rounded-lg text-xs" onClick={() => setOpenId(row.id)}><History className="mr-1 size-3.5" />Timeline</Button>{row.status === "FAILED" && !row.lastError?.includes("outcome unknown") && <Button type="button" size="sm" disabled={pending} className="h-8 rounded-lg bg-brand text-xs text-white hover:bg-brand-700" onClick={() => act(row.id, () => retryEnrollment(row.id), "Back in the queue")}><RotateCcw className="mr-1 size-3.5" />Retry</Button>}</div></td>
    </tr>)}</tbody></table></div></div>
      : <div className="rounded-3xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] px-6 py-14 text-center"><h2 className="text-lg font-bold text-foreground">{total === 0 ? "No leads yet" : "No leads match"}</h2><p className="mx-auto mt-2 max-w-md text-sm text-neutral-600">{total === 0 ? "Launch the journey or use “Add leads” in the builder to get started." : "Try a different search or status."}</p></div>}

    <Sheet open={!!openId} onOpenChange={(open) => { if (!open) setOpenId(null) }}>
      <SheetContent side="right" className="gap-0 overflow-y-auto border-[#DCE3F5] bg-[#FFFFFF] p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader className="border-b border-[#DDE5F7] p-5"><SheetTitle className="text-lg font-bold text-foreground">{timeline?.enrollment.lead.name ?? "Lead timeline"}</SheetTitle><SheetDescription>{timeline ? `${timeline.enrollment.lead.email ?? ""} · ${timeline.enrollment.journeyName}` : "Everything that happened to this lead"}</SheetDescription></SheetHeader>
        <div className="space-y-5 p-5">
          {loading && <p className="flex items-center gap-2 text-xs text-neutral-500"><Loader2 className="size-4 animate-spin" />Loading…</p>}
          {timeline && <>
            {timeline.enrollment.status === "FAILED" && <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4"><p className="text-xs font-semibold text-red-900">This lead stopped because of a problem</p>{timeline.enrollment.lastError && <p className="text-xs text-red-800">{timeline.enrollment.lastError}</p>}
              {unknown ? <div className="space-y-2"><p className="text-xs text-red-900">The server stopped while sending, so we can’t tell if the email arrived. Check your mail provider’s sent log, then choose:</p><div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => act(timeline.enrollment.id, () => retryEnrollment(timeline.enrollment.id, "mark_sent"), "Continuing without resending")} className="rounded-lg text-xs">It was delivered, continue</Button><Button type="button" size="sm" disabled={pending} onClick={() => act(timeline.enrollment.id, () => retryEnrollment(timeline.enrollment.id, "resend"), "Sending again")} className="rounded-lg bg-brand text-xs text-white hover:bg-brand-700">Send it again</Button></div></div>
                : <Button type="button" size="sm" disabled={pending} onClick={() => act(timeline.enrollment.id, () => retryEnrollment(timeline.enrollment.id), "Back in the queue")} className="rounded-lg bg-brand text-xs text-white hover:bg-brand-700"><RotateCcw className="mr-1 size-3.5" />Retry</Button>}</div>}
            <ol className="relative space-y-4 border-l border-[#DCE3F5] pl-5">{timeline.items.map((item, index) => <li key={index} className="relative"><span className={`absolute -left-[25px] top-1 size-2.5 rounded-full ring-4 ring-[#FFFFFF] ${DOT[item.tone]}`} /><p className="text-sm font-medium text-foreground">{item.title}</p>{item.detail && <p className="mt-0.5 break-all text-[11px] text-neutral-500">{item.detail}</p>}<p className="mt-0.5 text-[11px] text-neutral-400">{when(item.at)}</p></li>)}</ol>
            {["ACTIVE", "WAITING", "FAILED"].includes(timeline.enrollment.status) && <div className="border-t border-[#DDE5F7] pt-4"><Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => act(timeline.enrollment.id, () => removeFromJourney(timeline.enrollment.id), "Removed from the journey")} className="rounded-lg text-xs text-red-600 hover:text-red-700"><UserMinus className="mr-1 size-3.5" />Remove from journey</Button><p className="mt-1.5 text-[11px] text-neutral-500">Stops all further emails to this lead from this journey.</p></div>}
          </>}
        </div>
      </SheetContent>
    </Sheet>
  </>
}
