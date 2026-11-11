"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { setWhatsAppRole, swapWithBackup } from "@/actions/whatsapp-settings"
import { ROLE_HELP, ROLE_LABEL, type NumberRole } from "@/lib/whatsapp/routing"

const ROLES: NumberRole[] = ["BOTH", "CAMPAIGNS", "SUPPORT", "BACKUP"]

export function RolePicker({ accountId, assignedName, role, pointToSupport, otherNumbers, hasSpare, troubled }: { accountId: string; assignedName: string | null; role: NumberRole; pointToSupport: boolean; otherNumbers: boolean; hasSpare: boolean; troubled: boolean }) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  function save(next: NumberRole, point: boolean) {
    startTransition(async () => {
      const result = await setWhatsAppRole(accountId, { role: next, pointToSupport: point })
      if (!result.ok) return void toast.error(result.message ?? "Could not save")
      toast.success("Saved")
      router.refresh()
    })
  }
  if (assignedName) return <p className="mt-3 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3 text-xs text-neutral-700">This number belongs to <span className="font-semibold text-foreground">{assignedName}</span>. Their chats with leads go out from it. Change this under Numbers for your team.</p>
  return (
    <div className="mt-3 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3">
      <label className="flex flex-wrap items-center gap-2 text-xs font-semibold text-foreground">
        Used for
        <select aria-label="What this number is used for" value={role} disabled={pending} onChange={(event) => save(event.target.value as NumberRole, pointToSupport)} className="h-8 rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs font-medium">
          {ROLES.map((item) => <option key={item} value={item}>{ROLE_LABEL[item]}</option>)}
        </select>
      </label>
      <p className="mt-1.5 text-[11px] text-neutral-600">{ROLE_HELP[role]}</p>
      {role !== "BACKUP" && hasSpare && (
        <button type="button" disabled={pending} onClick={() => startTransition(async () => { const result = await swapWithBackup(accountId); if (!result.ok) return void toast.error(result.message ?? "Could not switch"); toast.success("The spare number has taken over"); router.refresh() })} className={`mt-2 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${troubled ? "border-amber-300 bg-amber-50 text-amber-900" : "border-[#C7D1EE] bg-white text-neutral-700"}`}>
          {troubled ? "Switch to the spare number" : "Swap with the spare number"}
        </button>
      )}
      {role === "CAMPAIGNS" && otherNumbers && (
        <label className="mt-2 flex cursor-pointer items-start gap-2 text-[11px] text-neutral-700">
          <input type="checkbox" checked={pointToSupport} disabled={pending} onChange={(event) => save(role, event.target.checked)} className="mt-0.5" />
          <span>When someone writes to this number, reply once with a link to the support number.</span>
        </label>
      )}
    </div>
  )
}
