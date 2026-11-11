"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { handOverTeamMember, loadHandoverPreview } from "@/actions/member-handover"
import type { HandoverPreview } from "@/lib/member-handover"

type Person = { userId: string; name: string }

export function HandoverDialog({ userId, name, others }: { userId: string; name: string; others: Person[] }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [preview, setPreview] = React.useState<HandoverPreview | null>(null)
  const [mode, setMode] = React.useState<"SPREAD" | "PERSON" | "POOL">("SPREAD")
  const [toUserId, setToUserId] = React.useState(others[0]?.userId ?? "")
  const [numberTo, setNumberTo] = React.useState("")
  const [deactivate, setDeactivate] = React.useState(true)
  const [pending, startTransition] = React.useTransition()

  React.useEffect(() => {
    if (!open) return
    let live = true
    loadHandoverPreview(userId).then((result) => { if (live && result.ok && result.data) setPreview(result.data); else if (live && !result.ok) toast.error(result.message ?? "Could not load") })
    return () => { live = false }
  }, [open, userId])

  function submit() {
    startTransition(async () => {
      const result = await handOverTeamMember({ userId, leads: mode === "PERSON" ? { mode, toUserId } : { mode }, numberToUserId: numberTo || null, deactivate })
      if (!result.ok) return void toast.error(result.message ?? "Could not hand over")
      toast.success(result.data?.summary ?? "Handed over")
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)} className="h-8 rounded-lg border-[#C7D1EE] px-2.5 text-[11px] font-semibold">Hand over</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="border-[#DCE3F5] bg-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg text-foreground">{name} is leaving</DialogTitle>
            <DialogDescription>Move their work to the team so no customer is left waiting.</DialogDescription>
          </DialogHeader>
          {!preview ? <p className="py-6 text-center text-sm text-neutral-500">Checking what {name} has…</p> : (
            <div className="space-y-5 text-sm">
              <div className="rounded-xl bg-[#F5F8FF] p-3 text-xs text-neutral-700">
                <p><strong>{preview.openLeads}</strong> open lead{preview.openLeads === 1 ? "" : "s"} to move. Their {preview.closedLeads} closed lead{preview.closedLeads === 1 ? "" : "s"} stay in their name so past sales are still counted.</p>
                <p className="mt-1">{preview.number ? <>WhatsApp number: <strong>{preview.number.display}</strong>.</> : "They have no WhatsApp number of their own."}{preview.sim ? <> SIM: <strong>{preview.sim}</strong>.</> : null}</p>
              </div>
              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-foreground">Open leads go to</legend>
                {([["SPREAD", "Everyone taking leads, shared out evenly"], ["PERSON", "One person"], ["POOL", "Nobody yet (they wait in the Leads list)"]] as const).map(([value, label]) => (
                  <label key={value} className="flex cursor-pointer items-center gap-2 text-xs"><input type="radio" name="mode" checked={mode === value} onChange={() => setMode(value)} />{label}</label>
                ))}
                {mode === "PERSON" && <select aria-label="Person to receive the leads" value={toUserId} onChange={(event) => setToUserId(event.target.value)} className="h-9 w-full rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs">{others.map((person) => <option key={person.userId} value={person.userId}>{person.name}</option>)}</select>}
              </fieldset>
              {preview.number && (
                <label className="block space-y-1 text-xs font-semibold text-foreground">WhatsApp number {preview.number.display} goes to
                  <select aria-label="Person to receive the WhatsApp number" value={numberTo} onChange={(event) => setNumberTo(event.target.value)} className="h-9 w-full rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs font-normal">
                    <option value="">Nobody (it becomes a shared number)</option>
                    {others.map((person) => <option key={person.userId} value={person.userId}>{person.name}</option>)}
                  </select>
                </label>
              )}
              <label className="flex cursor-pointer items-start gap-2 text-xs"><input type="checkbox" checked={deactivate} onChange={(event) => setDeactivate(event.target.checked)} className="mt-0.5" />Switch {name} off, so they can no longer sign in</label>
              <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button><Button type="button" disabled={pending || (mode === "PERSON" && !toUserId)} onClick={submit} className="rounded-xl bg-brand text-white hover:bg-brand-700">Hand over</Button></div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
