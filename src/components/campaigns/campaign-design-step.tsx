"use client"

import * as React from "react"
import { toast } from "sonner"
import { Check, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmailDesignEditor } from "@/components/campaigns/email-design-editor"
import { saveCampaignDesign } from "@/actions/campaign-setup"
import { type EmailDesign } from "@/lib/campaign-design"

export function CampaignDesignStep({ campaignId, initial, onChange, onSaved }: {
  campaignId: string; initial: EmailDesign; onChange: (design: EmailDesign) => void; onSaved: () => void
}) {
  const [design, setDesign] = React.useState<EmailDesign>(initial)
  const [pending, startTransition] = React.useTransition()
  function update(next: EmailDesign) { setDesign(next); onChange(next) }
  function save() {
    startTransition(async () => { const result = await saveCampaignDesign(campaignId, design); if (result.ok) { onSaved(); toast.success("Email design saved") } else toast.error(result.message ?? "Could not save design") })
  }
  return <div className="space-y-6"><div><h2 className="text-xl font-bold text-foreground">Design your email</h2><p className="mt-1 text-sm text-neutral-600">Choose the editor that fits your message. Each version stays in this draft while you compare editors.</p></div>
    <EmailDesignEditor design={design} onChange={update} />
    <div className="flex justify-end border-t border-[#DDE5F7] pt-5"><Button type="button" disabled={pending} onClick={save} className="rounded-xl bg-brand text-white hover:bg-brand-700">{pending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Check className="mr-2 size-4" />}Save design</Button></div>
  </div>
}
