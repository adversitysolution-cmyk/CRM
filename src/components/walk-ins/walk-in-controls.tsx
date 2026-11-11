"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { setFormAsksStaffId } from "@/actions/staff-links"

export function CopyLink({ link }: { link: string }) {
  const [done, setDone] = React.useState(false)
  return (
    <Button type="button" variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(link); setDone(true); setTimeout(() => setDone(false), 1500) } catch { toast.error("Could not copy. Select the link and copy it by hand.") } }} className="h-8 rounded-lg border-[#C7D1EE] px-2.5 text-[11px] font-semibold">
      {done ? <Check className="mr-1 size-3.5" /> : <Copy className="mr-1 size-3.5" />}{done ? "Copied" : "Copy link"}
    </Button>
  )
}

export function AskStaffIdToggle({ formId, initial }: { formId: string; initial: boolean }) {
  const router = useRouter()
  const [on, setOn] = React.useState(initial)
  const [pending, startTransition] = React.useTransition()
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm text-neutral-800">
      <Checkbox checked={on} disabled={pending} className="mt-0.5" onCheckedChange={(value) => {
        const next = value === true
        setOn(next)
        startTransition(async () => {
          const result = await setFormAsksStaffId(formId, next)
          if (!result.ok) { setOn(!next); return void toast.error(result.message ?? "Could not save") }
          toast.success(next ? "The form now has a Staff ID box" : "The Staff ID box is removed")
          router.refresh()
        })
      }} />
      <span>Add an optional <strong>Staff ID</strong> box to this form. A salesperson tells the customer to fill the form and gives their ID, and the lead becomes theirs. People who use a personal link do not see the box.</span>
    </label>
  )
}
