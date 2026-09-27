"use client"

import { useActionState, useEffect } from "react"
import { toast } from "sonner"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { updateReconnectSettings } from "@/actions/settings"
import type { ActionResult } from "@/actions/auth"
import { Loader2 } from "lucide-react"

const initialState: ActionResult = { ok: false }

export function ReconnectSettingsForm({
  reconnectIntervalDays,
  recycleIntervalDays,
  disabled,
}: {
  reconnectIntervalDays: number
  recycleIntervalDays: number
  disabled: boolean
}) {
  const [state, formAction, pending] = useActionState(updateReconnectSettings, initialState)

  useEffect(() => {
    if (state.ok) toast.success("Retention settings updated")
  }, [state])

  return (
    <form action={formAction} className="space-y-4 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
      <div className="space-y-1.5">
        <Label htmlFor="reconnectIntervalDays" className="text-xs font-semibold text-neutral-800">
          Reconnect won customers after (days)
        </Label>
        <Input
          id="reconnectIntervalDays"
          name="reconnectIntervalDays"
          type="number"
          min={1}
          max={730}
          defaultValue={reconnectIntervalDays}
          disabled={disabled || pending}
          className="h-10 w-32 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900"
        />
        <p className="text-[11px] text-neutral-500">
          When a lead enters a won stage, it automatically re-enters the pipeline this many days later for a
          repeat-business follow-up. Applies to leads converted after you save.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="recycleIntervalDays" className="text-xs font-semibold text-neutral-800">
          Recycle lost leads after (days)
        </Label>
        <Input
          id="recycleIntervalDays"
          name="recycleIntervalDays"
          type="number"
          min={1}
          max={730}
          defaultValue={recycleIntervalDays}
          disabled={disabled || pending}
          className="h-10 w-32 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900"
        />
        <p className="text-[11px] text-neutral-500">
          When a lead enters a lost stage, it automatically re-enters the pipeline this many days later for a
          second attempt. Applies to leads lost after you save.
        </p>
      </div>

      {!disabled && (
        <Button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold h-10 px-4"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : "Save retention settings"}
        </Button>
      )}
    </form>
  )
}
