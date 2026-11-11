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
  dormantAfterDays,
  reviewUrl,
  disabled,
}: {
  reconnectIntervalDays: number
  recycleIntervalDays: number
  dormantAfterDays: number
  reviewUrl: string | null
  disabled: boolean
}) {
  const [state, formAction, pending] = useActionState(updateReconnectSettings, initialState)

  useEffect(() => {
    if (state.ok) toast.success("Retention settings updated")
  }, [state])

  return (
    <form action={formAction} className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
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
          className="h-10 w-32 rounded-xl border-[#C7D1EE] bg-white px-3 text-sm text-foreground"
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
          className="h-10 w-32 rounded-xl border-[#C7D1EE] bg-white px-3 text-sm text-foreground"
        />
        <p className="text-[11px] text-neutral-500">
          When a lead enters a lost stage, it automatically re-enters the pipeline this many days later for a
          second attempt. Applies to leads lost after you save.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="dormantAfterDays" className="text-xs font-semibold text-neutral-800">
          Set leads aside as inactive after (days, 0 = never)
        </Label>
        <Input
          id="dormantAfterDays"
          name="dormantAfterDays"
          type="number"
          min={0}
          max={730}
          defaultValue={dormantAfterDays}
          disabled={disabled || pending}
          className="h-10 w-32 rounded-xl border-[#C7D1EE] bg-white px-3 text-sm text-foreground"
        />
        <p className="text-[11px] text-neutral-500">
          An open lead nobody has spoken to, who has not written back or opened anything you sent, for this many days leaves your work lists and counts.
          Nothing is deleted, and the lead comes back by itself, with its owner told, the moment the person gets in touch. Workspaces that existed before this
          setting started with it switched off.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="reviewUrl" className="text-xs font-semibold text-neutral-800">
          Where happy customers leave a review
        </Label>
        <Input
          id="reviewUrl"
          name="reviewUrl"
          type="url"
          maxLength={500}
          defaultValue={reviewUrl ?? ""}
          placeholder="https://g.page/r/your-business/review"
          disabled={disabled || pending}
          className="h-10 rounded-xl border-[#C7D1EE] bg-white px-3 text-sm text-foreground"
        />
        <p className="text-[11px] text-neutral-500">
          Your Google review link, for example. After-sales messages use it wherever you write <code>{"{review_link}"}</code>. Leave blank if you do not ask for reviews.
        </p>
        {!state.ok && state.fieldErrors?.reviewUrl?.[0] && <p className="text-[11px] font-medium text-red-600">{state.fieldErrors.reviewUrl[0]}</p>}
      </div>

      {!disabled && (
        <Button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-brand text-white hover:bg-brand-700 text-xs font-semibold h-10 px-4"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : "Save retention settings"}
        </Button>
      )}
    </form>
  )
}
