"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { saveQrChannel } from "@/actions/qr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export type ChannelDraft = { id?: string; name: string; typeId: string | null; intro: string; status: "ACTIVE" | "PAUSED" }
const ANY = "any"
const inputClass = "h-10 rounded-xl border-[#C7D1EE] bg-white text-sm"

export function ChannelForm({ initial, types, formLinked = false }: { initial: ChannelDraft; types: { id: string; name: string }[]; /** A QR code that opens one of your forms has no questions of its own to set up here. */ formLinked?: boolean }) {
  const router = useRouter()
  const [draft, setDraft] = React.useState(initial)
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()
  const update = (patch: Partial<ChannelDraft>) => setDraft((current) => ({ ...current, ...patch }))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const result = await saveQrChannel(draft)
      if (!result.ok || !result.data) {
        setError(result.ok ? "Could not save" : (result.message ?? "Could not save"))
        return
      }
      toast.success(draft.id ? "Saved" : "QR code created")
      router.push(`/dashboard/qr/${result.data.id}`)
      router.refresh()
    })
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs" noValidate>
      {error && <Alert variant="destructive" className="border-red-200 bg-red-50/80 text-xs text-red-800"><AlertDescription>{error}</AlertDescription></Alert>}
      <div className="space-y-1.5">
        <Label htmlFor="qr-name" className="text-xs font-semibold text-neutral-700">Where will it be shown?</Label>
        <Input id="qr-name" value={draft.name} onChange={(e) => update({ name: e.target.value })} maxLength={80} placeholder="For example: Store window poster" autoFocus={!draft.id} className={inputClass} />
        <p className="text-[11px] text-neutral-500">Only your team sees this. It lets you see which place brings people in.</p>
      </div>
      {!formLinked && <><div className="space-y-1.5">
        <Label className="text-xs font-semibold text-neutral-700">What does the form ask about?</Label>
        <Select value={draft.typeId ?? ANY} onValueChange={(value) => update({ typeId: value === ANY ? null : value })}>
          <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
          <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
            <SelectItem value={ANY} className="text-xs">Let the customer choose the type</SelectItem>
            {types.map((type) => <SelectItem key={type.id} value={type.id} className="text-xs">Only {type.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <p className="text-[11px] text-neutral-500">The questions come from your products: for a laptop type they will be the options and details you set up, such as RAM and storage.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="qr-intro" className="text-xs font-semibold text-neutral-700">A welcome line (optional)</Label>
        <Textarea id="qr-intro" value={draft.intro} onChange={(e) => update({ intro: e.target.value })} rows={2} maxLength={300} placeholder="For example: Looking for a laptop? Tell us what you need and we will check if we have it." className="rounded-xl border-[#C7D1EE] bg-white text-sm" />
      </div></>}
      {draft.id && (
        <div className="max-w-xs space-y-1.5">
          <Label className="text-xs font-semibold text-neutral-700">Status</Label>
          <Select value={draft.status} onValueChange={(value) => update({ status: value as "ACTIVE" | "PAUSED" })}>
            <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
            <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
              <SelectItem value="ACTIVE" className="text-xs">Active</SelectItem>
              <SelectItem value="PAUSED" className="text-xs">Paused: the form shows “not available”</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="flex gap-2">
        <Button asChild variant="outline" className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]"><Link href="/dashboard/qr">Cancel</Link></Button>
        <Button type="submit" disabled={pending || !draft.name.trim()} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : draft.id ? "Save changes" : "Create QR code"}</Button>
      </div>
    </form>
  )
}
