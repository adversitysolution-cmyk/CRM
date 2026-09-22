"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { setCampaignStatus } from "@/actions/campaigns"

const STATUSES = ["DRAFT", "ACTIVE", "COMPLETED"] as const

export function CampaignStatusSelect({ campaignId, status }: { campaignId: string; status: string }) {
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()

  return (
    <Select
      value={status}
      disabled={pending}
      onValueChange={(next) => {
        startTransition(async () => {
          const result = await setCampaignStatus(campaignId, next as (typeof STATUSES)[number])
          if (result.ok) {
            toast.success(`Campaign marked ${next}`)
            router.refresh()
          } else {
            toast.error(result.message ?? "Couldn't update status")
          }
        })
      }}
    >
      <SelectTrigger className="h-9 w-36 rounded-xl border-[#D8D5CD] bg-white text-xs font-semibold">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STATUSES.map((s) => (
          <SelectItem key={s} value={s}>
            {s}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
