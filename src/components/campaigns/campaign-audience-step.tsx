"use client"

import * as React from "react"
import { toast } from "sonner"
import { Check, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AudiencePicker, type AudienceApi } from "@/components/audience/audience-picker"
import { audienceSchema, type AudienceSelection } from "@/lib/campaign-audience-schema"
import { getCampaignAudienceLeads, previewCampaignAudience, saveCampaignAudience, searchAudienceLeads } from "@/actions/campaign-setup"

export function CampaignAudienceStep({ campaignId, sources, initial, onChange, onSaved }: {
  campaignId: string; sources: { id: string; name: string }[]; initial: AudienceSelection; onChange: (selection: AudienceSelection) => void; onSaved: (selection: AudienceSelection, count: number) => void
}) {
  const [pending, startTransition] = React.useTransition()
  const api = React.useMemo<AudienceApi>(() => ({
    preview: (selection) => previewCampaignAudience(campaignId, selection),
    search: (query) => searchAudienceLeads(campaignId, query),
    getLeads: (ids) => getCampaignAudienceLeads(campaignId, ids),
  }), [campaignId])
  function save(selection: AudienceSelection, count: number) {
    const parsed = audienceSchema.safeParse(selection)
    if (!parsed.success) return toast.error(parsed.error.issues[0]?.message ?? "Check the audience")
    startTransition(async () => { const result = await saveCampaignAudience(campaignId, parsed.data); if (result.ok) { onSaved(parsed.data, count); toast.success("Audience saved") } else toast.error(result.message ?? "Could not save audience") })
  }
  return <div className="space-y-6"><div><h2 className="text-xl font-bold text-foreground">Who should receive it?</h2><p className="mt-1 text-sm text-neutral-600">Use leads already in LeadHub. The final recipient list will be confirmed when you send.</p></div>
    <AudiencePicker api={api} sources={sources} initial={initial} onChange={onChange} footer={({ selection, preview, previewing }) => <div className="flex flex-col gap-3 border-t border-[#DDE5F7] pt-5 sm:flex-row sm:items-center sm:justify-between"><p className="max-w-lg text-xs leading-relaxed text-neutral-500">Duplicate addresses are counted once. Unsubscribed addresses are excluded. Confirm that you have permission to email the selected contacts before sending.</p><Button type="button" onClick={() => save(selection, preview?.eligible ?? 0)} disabled={pending || previewing || !preview} className="rounded-xl bg-brand text-white hover:bg-brand-700">{pending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Check className="mr-2 size-4" />}Save audience</Button></div>} />
  </div>
}
