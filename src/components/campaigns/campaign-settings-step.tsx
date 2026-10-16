"use client"

import * as React from "react"
import { toast } from "sonner"
import { Check, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { saveCampaignSettings } from "@/actions/campaign-setup"
import { localDateTimeInput, type CampaignSettings } from "@/lib/campaign-settings"

function SettingToggle({ title, note, checked, onChange }: { title: string; note: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <div className="flex items-start justify-between gap-4 border-b border-[#E9EEFC] py-4 last:border-0"><div><p className="text-sm font-semibold text-foreground">{title}</p><p className="mt-1 text-xs leading-relaxed text-neutral-500">{note}</p></div><Switch checked={checked} onCheckedChange={onChange} aria-label={title} className="mt-0.5 data-checked:bg-brand" /></div>
}

export function CampaignSettingsStep({ campaignId, initial, onChange, onSaved }: { campaignId: string; initial: CampaignSettings; onChange: (settings: CampaignSettings) => void; onSaved: () => void }) {
  const [settings, setSettings] = React.useState(initial)
  const [pending, startTransition] = React.useTransition()
  function update(patch: Partial<CampaignSettings>) { const next = { ...settings, ...patch }; setSettings(next); onChange(next) }
  function save() { startTransition(async () => {
    const result = await saveCampaignSettings(campaignId, settings)
    if (result.ok) { onSaved(); toast.success("Additional settings saved") }
    else toast.error(result.message ?? "Could not save settings")
  }) }
  return <div className="space-y-6"><div><h2 className="text-xl font-bold text-foreground">Additional settings</h2><p className="mt-1 text-sm text-neutral-600">Control how this email appears, how links are measured, and when sending stops.</p></div>
    <section className="rounded-2xl border border-[#DCE3F5] p-5"><h3 className="text-sm font-bold text-foreground">Personalization and replies</h3><SettingToggle title="Show recipient name" note="Use the lead's name in the inbox To field when one is available." checked={settings.personalizeTo} onChange={(value) => update({ personalizeTo: value })} /><div className="space-y-2 pt-4"><Label htmlFor="reply-to">Reply-to address <span className="font-normal text-neutral-500">(optional)</span></Label><Input id="reply-to" type="email" value={settings.replyToEmail} onChange={(event) => update({ replyToEmail: event.target.value })} placeholder="replies@yourcompany.com" /><p className="text-xs text-neutral-500">Replies go here instead of the sender address.</p></div></section>
    <section className="rounded-2xl border border-[#DCE3F5] p-5"><h3 className="text-sm font-bold text-foreground">Links and tracking</h3><SettingToggle title="Add UTM tracking" note="Append source, medium, and campaign parameters to website links." checked={settings.utmTracking} onChange={(value) => update({ utmTracking: value })} />{settings.utmTracking && <div className="space-y-2 pt-4"><Label htmlFor="utm-campaign">UTM campaign name</Label><Input id="utm-campaign" value={settings.utmCampaign} onChange={(event) => update({ utmCampaign: event.target.value })} placeholder="diwali-offer" /><p className="text-xs text-neutral-500">If empty, the campaign name is used.</p></div>}<SettingToggle title="View in browser link" note="Add a browser version link above the email content." checked={settings.viewInBrowser} onChange={(value) => update({ viewInBrowser: value })} /></section>
    <section className="rounded-2xl border border-[#DCE3F5] p-5"><h3 className="text-sm font-bold text-foreground">Subscription and timing</h3><div className="mt-4 space-y-2"><Label htmlFor="unsubscribe-page">Custom unsubscribe confirmation URL <span className="font-normal text-neutral-500">(optional)</span></Label><Input id="unsubscribe-page" type="url" value={settings.customUnsubscribeUrl} onChange={(event) => update({ customUnsubscribeUrl: event.target.value })} placeholder="https://yourcompany.com/goodbye" /><p className="text-xs text-neutral-500">After someone confirms unsubscribe, redirect them to this page. The unsubscribe link is always included.</p></div><div className="mt-5 space-y-2"><Label htmlFor="expiration">Stop sending after <span className="font-normal text-neutral-500">(optional)</span></Label><Input id="expiration" type="datetime-local" value={settings.expiresAt ? localDateTimeInput(settings.expiresAt) : ""} onChange={(event) => update({ expiresAt: event.target.value ? new Date(event.target.value).toISOString() : "" })} /><p className="text-xs text-neutral-500">Recipients still pending at this time will be skipped. Times are shown in your browser&apos;s local time.</p></div></section>
    <section className="rounded-2xl border border-[#DCE3F5] p-5"><h3 className="text-sm font-bold text-foreground">Header and footer</h3><div className="mt-4 space-y-2"><Label htmlFor="header-text">Header message</Label><Textarea id="header-text" maxLength={500} value={settings.headerText} onChange={(event) => update({ headerText: event.target.value })} placeholder="A short introduction above your design" className="min-h-20" /></div><div className="mt-4 space-y-2"><Label htmlFor="footer-text">Footer message</Label><Textarea id="footer-text" maxLength={1000} value={settings.footerText} onChange={(event) => update({ footerText: event.target.value })} placeholder="Your company address or contact details" className="min-h-20" /><p className="text-xs text-neutral-500">Your unsubscribe link is added below this message automatically.</p></div></section>
    <div className="flex justify-end border-t border-[#DDE5F7] pt-5"><Button type="button" disabled={pending} onClick={save} className="rounded-xl bg-brand text-white hover:bg-brand-700">{pending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Check className="mr-2 size-4" />}Save settings</Button></div>
  </div>
}
