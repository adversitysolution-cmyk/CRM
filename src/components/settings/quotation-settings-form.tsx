"use client"

import { useActionState, useEffect } from "react"
import { toast } from "sonner"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { updateQuotationSettings } from "@/actions/settings"
import type { ActionResult } from "@/actions/auth"
import { Loader2 } from "lucide-react"

const initialState: ActionResult = { ok: false }

export function QuotationSettingsForm({
  quotationTermsText,
  quotationValidityDays,
  disabled,
}: {
  quotationTermsText: string | null
  quotationValidityDays: number
  disabled: boolean
}) {
  const [state, formAction, pending] = useActionState(updateQuotationSettings, initialState)

  useEffect(() => {
    if (state.ok) toast.success("Quotation settings updated")
  }, [state])

  return (
    <form action={formAction} className="space-y-4 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
      <div className="space-y-1.5">
        <Label htmlFor="quotationValidityDays" className="text-xs font-semibold text-neutral-800">
          Valid for (days)
        </Label>
        <Input
          id="quotationValidityDays"
          name="quotationValidityDays"
          type="number"
          min={1}
          max={365}
          defaultValue={quotationValidityDays}
          disabled={disabled || pending}
          className="h-10 w-32 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900"
        />
        <p className="text-[11px] text-neutral-500">
          Printed on every new quotation&apos;s PDF as a &quot;Valid until&quot; date, counted from when it&apos;s created.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="quotationTermsText" className="text-xs font-semibold text-neutral-800">
          Terms &amp; conditions
        </Label>
        <Textarea
          id="quotationTermsText"
          name="quotationTermsText"
          defaultValue={quotationTermsText ?? ""}
          placeholder="e.g. 50% advance on confirmation, balance on delivery. Prices exclude applicable taxes unless stated."
          disabled={disabled || pending}
          className="min-h-24 rounded-xl border-[#D8D5CD] bg-white px-3 py-2 text-sm text-neutral-900"
        />
        <p className="text-[11px] text-neutral-500">Printed verbatim in every quotation PDF&apos;s footer.</p>
      </div>

      {!disabled && (
        <Button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold h-10 px-4"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : "Save quotation settings"}
        </Button>
      )}
    </form>
  )
}
