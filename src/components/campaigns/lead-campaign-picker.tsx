"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { setLeadCampaign } from "@/actions/campaigns"

export function LeadCampaignPicker({
  leadId,
  currentCampaignId,
  campaigns,
}: {
  leadId: string
  currentCampaignId: string | null
  campaigns: { id: string; name: string }[]
}) {
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()

  if (campaigns.length === 0) {
    return <span className="text-xs text-neutral-400">No campaigns yet</span>
  }

  return (
    <Select
      value={currentCampaignId ?? "none"}
      disabled={pending}
      onValueChange={(value) => {
        startTransition(async () => {
          const result = await setLeadCampaign(leadId, value === "none" ? null : value)
          if (result.ok) {
            router.refresh()
          } else {
            toast.error(result.message ?? "Couldn't update campaign")
          }
        })
      }}
    >
      <SelectTrigger className="h-8 w-40 rounded-lg border-[#D8D5CD] bg-white text-[11px]">
        <SelectValue placeholder="No campaign" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">No campaign</SelectItem>
        {campaigns.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
