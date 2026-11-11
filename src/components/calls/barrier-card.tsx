"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { setLeadBarrier } from "@/actions/lead-barrier"
import { BARRIERS } from "@/lib/stock-alert-whatsapp"

/** One tap to note why a person has not bought yet. It shows on reports and can steer a follow-up plan. */
export function BarrierCard({ leadId, current }: { leadId: string; current: string | null }) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const choose = (key: string | null) => startTransition(async () => {
    const result = await setLeadBarrier(leadId, key)
    if (result.ok) router.refresh()
    else toast.error(result.message ?? "Could not save")
  })
  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
      <h3 className="mb-1 text-base font-bold text-foreground">What is holding them back?</h3>
      <p className="mb-3 text-xs text-neutral-500">Ask, then tap what they said. It helps the team and the reports see why people do not buy.</p>
      <div className="flex flex-wrap gap-1.5">
        {BARRIERS.map((barrier) => (
          <button key={barrier.key} type="button" disabled={pending} title={barrier.hint} onClick={() => choose(current === barrier.key ? null : barrier.key)} aria-pressed={current === barrier.key} className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-60 ${current === barrier.key ? "border-brand bg-brand text-white" : "border-[#C7D1EE] bg-white text-neutral-700 hover:bg-[#ECF1FF]"}`}>{barrier.label}</button>
        ))}
      </div>
    </div>
  )
}
