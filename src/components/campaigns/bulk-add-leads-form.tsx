"use client"

import * as React from "react"
import { useActionState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { bulkAddLeadsToCampaign, type BulkAddResult } from "@/actions/campaigns"
import { LEAD_STAGES, STAGE_LABEL } from "@/lib/lead-stage"
import { UserPlus, Loader2 } from "lucide-react"

const initialState: BulkAddResult = { ok: false }

export function BulkAddLeadsForm({
  campaignId,
  sources,
}: {
  campaignId: string
  sources: { id: string; name: string }[]
}) {
  const [state, formAction, pending] = useActionState(bulkAddLeadsToCampaign, initialState)
  const [stage, setStage] = React.useState("all")
  const [sourceId, setSourceId] = React.useState("all")
  const router = useRouter()

  React.useEffect(() => {
    if (state.ok && state.data) {
      toast.success(`Added ${state.data.count} lead${state.data.count === 1 ? "" : "s"} to this campaign`)
      router.refresh()
    } else if (!state.ok && state.message) {
      toast.error(state.message)
    }
  }, [state, router])

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="campaignId" value={campaignId} />
      <input type="hidden" name="stage" value={stage === "all" ? "" : stage} />
      <input type="hidden" name="sourceId" value={sourceId === "all" ? "" : sourceId} />

      <p className="text-xs text-neutral-500">
        Tag every lead matching these filters into this campaign. Leaving a filter on &quot;All&quot; matches
        everything for that field.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-neutral-700">Stage</Label>
          <Select value={stage} onValueChange={setStage}>
            <SelectTrigger className="h-9 w-full rounded-xl border-[#D8D5CD] bg-white text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All stages</SelectItem>
              {LEAD_STAGES.map((s) => (
                <SelectItem key={s} value={s}>
                  {STAGE_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-neutral-700">Source</Label>
          <Select value={sourceId} onValueChange={setSourceId}>
            <SelectTrigger className="h-9 w-full rounded-xl border-[#D8D5CD] bg-white text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              {sources.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="ba-from" className="text-xs font-semibold text-neutral-700">
            Received from
          </Label>
          <Input id="ba-from" name="from" type="date" className="h-9 rounded-xl border-[#D8D5CD] bg-white text-xs text-neutral-900" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ba-to" className="text-xs font-semibold text-neutral-700">
            Received to
          </Label>
          <Input id="ba-to" name="to" type="date" className="h-9 rounded-xl border-[#D8D5CD] bg-white text-xs text-neutral-900" />
        </div>
      </div>

      <Button
        type="submit"
        disabled={pending}
        className="h-9 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold w-full"
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : <UserPlus className="size-3.5" />}
        Add matching leads
      </Button>
    </form>
  )
}
