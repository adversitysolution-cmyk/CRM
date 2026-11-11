"use client"

import { useActionState, useEffect, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { CopyButton } from "@/components/copy-button"
import { rotateTrackingKey, saveTrackingDomains } from "@/actions/site-tracking"
import type { ActionResult } from "@/actions/auth"

const initial: ActionResult = { ok: false }

export function TrackingSetup({ domains, snippet }: { domains: string[]; snippet: string | null }) {
  const [state, action, pending] = useActionState(saveTrackingDomains, initial)
  const [rotating, startRotate] = useTransition()
  const router = useRouter()
  useEffect(() => {
    if (state.ok) toast.success("Saved")
  }, [state])

  return (
    <div className="space-y-5">
      <form action={action} className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <label htmlFor="domains" className="text-sm font-bold text-foreground">Your website</label>
        <p className="text-xs text-neutral-600">Only these sites can send visits. Put one address per line, like <code>technest.in</code>. Sub-sites such as <code>shop.technest.in</code> are included. Leave it empty to switch tracking off.</p>
        <Textarea id="domains" name="domains" defaultValue={domains.join("\n")} rows={3} maxLength={600} placeholder="technest.in" className="rounded-xl border-[#C7D1EE] bg-white text-sm" />
        {!state.ok && state.message && <p className="text-xs font-medium text-red-600">{state.message}</p>}
        <Button type="submit" disabled={pending} className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : "Save"}</Button>
      </form>

      {snippet && (
        <div className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
          <p className="text-sm font-bold text-foreground">Add this to your website</p>
          <p className="text-xs text-neutral-600">Paste it just before <code>&lt;/head&gt;</code> on every page (or give it to your web developer). It keeps a random id in the visitor&apos;s own browser and reports which page they are on. It does not read forms, typed text or the address bar&apos;s search words, and it stays silent for visitors whose browser says Do Not Track.</p>
          <pre className="overflow-x-auto rounded-xl bg-[#F5F8FF] p-3 text-[11px] leading-relaxed text-neutral-800">{snippet}</pre>
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton value={snippet} label="Copy snippet" />
            <Button type="button" variant="outline" disabled={rotating} onClick={() => startRotate(async () => { const result = await rotateTrackingKey(); if (result.ok) { toast.success("New key created. Update the snippet on your website."); router.refresh() } else toast.error(result.message ?? "Could not change the key") })} className="h-9 rounded-xl text-xs font-semibold">Make a new key</Button>
          </div>
          <p className="text-[11px] text-neutral-500">If your site has its own enquiry form, call <code>leadhub(&apos;identify&apos;, {"{"} email, phone {"}"})</code> after it is sent, and the visit is tied to that customer when they are already in LeadHub. To let a visitor opt out, call <code>leadhub(&apos;optout&apos;)</code>. Mention website visit tracking in your privacy policy.</p>
        </div>
      )}
    </div>
  )
}
