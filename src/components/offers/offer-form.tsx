"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2, Search, X } from "lucide-react"
import { toast } from "sonner"
import { saveOffer } from "@/actions/offers"
import { suggestSharedCode } from "@/lib/offer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export type OfferDraft = { id?: string; name: string; benefit: string; terms: string; startsOn: string; endsOn: string; maxRedemptions: string; productIds: string[]; status: "ACTIVE" | "PAUSED"; codeType: "PERSONAL" | "SHARED"; sharedCode: string; oncePerCustomer: boolean }
const inputClass = "h-10 rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground"

export function OfferForm({ initial, products, locked = false }: { initial: OfferDraft; products: { id: string; name: string }[]; /** True once codes have been given or used: the code type can no longer change. */ locked?: boolean }) {
  const router = useRouter()
  const [draft, setDraft] = React.useState(initial)
  const [error, setError] = React.useState<string | null>(null)
  const [query, setQuery] = React.useState("")
  const [open, setOpen] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  const update = (patch: Partial<OfferDraft>) => setDraft((current) => ({ ...current, ...patch }))
  const byId = new Map(products.map((product) => [product.id, product.name]))
  const matches = products.filter((product) => !draft.productIds.includes(product.id) && product.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8)

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const result = await saveOffer(draft)
      if (!result.ok) {
        setError(result.message ?? "Could not save the offer")
        return
      }
      toast.success(draft.id ? "Offer saved" : "Offer created")
      router.push("/dashboard/offers")
      router.refresh()
    })
  }

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {error && <Alert variant="destructive" className="border-red-200 bg-red-50/80 text-xs text-red-800"><AlertDescription>{error}</AlertDescription></Alert>}

      <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <div className="space-y-1.5">
          <Label htmlFor="o-name" className="text-xs font-semibold text-neutral-700">Name (only your team sees this)</Label>
          <Input id="o-name" value={draft.name} onChange={(e) => update({ name: e.target.value })} maxLength={80} placeholder="For example: Sorry offer, October" autoFocus={!draft.id} className={inputClass} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="o-benefit" className="text-xs font-semibold text-neutral-700">What does the customer get?</Label>
          <Input id="o-benefit" value={draft.benefit} onChange={(e) => update({ benefit: e.target.value })} maxLength={200} placeholder="For example: 10% off any accessory, or a free service visit" className={inputClass} />
          <p className="text-[11px] text-neutral-500">Say it plainly. This exact sentence is what they see in the email and on their offer page.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="o-terms" className="text-xs font-semibold text-neutral-700">Terms</Label>
          <Textarea id="o-terms" value={draft.terms} onChange={(e) => update({ terms: e.target.value })} rows={4} maxLength={2000} placeholder="For example: One use per customer. Cannot be combined with other offers. Show your code at the store." className="rounded-xl border-[#C7D1EE] bg-white text-sm" />
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-foreground">How do people get it?</h2>
          {locked && <p className="text-[11px] text-amber-700">This offer has already been given out, so this cannot be changed.</p>}
        </div>
        {([["PERSONAL", "A personal code for each person", "You give it to customers one by one, or send it as an apology. Each code works once, and you see exactly who used it."], ["SHARED", "One shared code for everyone", "One code anyone can use, such as LAUNCH25. Good for a new store, a new product, a poster or a QR code. You see how many times it was used."]] as const).map(([value, label, hint]) => (
          <label key={value} className={`flex items-start gap-3 rounded-xl border p-3 ${locked ? "opacity-70" : "cursor-pointer"} ${draft.codeType === value ? "border-brand bg-[#F5F8FF]" : "border-[#E5EBFA]"}`}>
            <input type="radio" name="codeType" disabled={locked} checked={draft.codeType === value} onChange={() => update({ codeType: value, sharedCode: value === "SHARED" && !draft.sharedCode ? suggestSharedCode(draft.name) : draft.sharedCode })} className="mt-1 accent-[#1212C8]" />
            <span><span className="block text-sm font-semibold text-foreground">{label}</span><span className="text-[11px] text-neutral-500">{hint}</span></span>
          </label>
        ))}
        {draft.codeType === "SHARED" && (
          <div className="space-y-3 rounded-xl bg-[#F8FAFF] p-3">
            <div className="space-y-1.5">
              <Label htmlFor="o-shared" className="text-xs font-semibold text-neutral-700">The code</Label>
              <div className="flex items-center gap-2">
                <Input id="o-shared" value={draft.sharedCode} onChange={(e) => update({ sharedCode: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20) })} placeholder="LAUNCH25" className={`${inputClass} max-w-[14rem] font-mono tracking-widest`} />
                <button type="button" onClick={() => update({ sharedCode: suggestSharedCode(draft.name) })} className="text-[11px] font-semibold text-brand hover:underline">Suggest one</button>
              </div>
              <p className="text-[11px] text-neutral-500">3 to 20 letters or numbers. Easy to read out or type is best.</p>
            </div>
            <label className="flex cursor-pointer items-start gap-2 text-xs text-neutral-700">
              <input type="checkbox" checked={draft.oncePerCustomer} onChange={(e) => update({ oncePerCustomer: e.target.checked })} className="mt-0.5 accent-[#1212C8]" />
              <span>Each customer can use it only once, when you pick the customer at the counter</span>
            </label>
          </div>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <h2 className="text-sm font-bold text-foreground">When and how many</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="o-start" className="text-xs font-semibold text-neutral-700">Starts (optional)</Label>
            <Input id="o-start" type="date" value={draft.startsOn} onChange={(e) => update({ startsOn: e.target.value })} className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="o-end" className="text-xs font-semibold text-neutral-700">Ends (optional)</Label>
            <Input id="o-end" type="date" value={draft.endsOn} onChange={(e) => update({ endsOn: e.target.value })} className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="o-max" className="text-xs font-semibold text-neutral-700">Most that can be used</Label>
            <Input id="o-max" value={draft.maxRedemptions} onChange={(e) => update({ maxRedemptions: e.target.value })} inputMode="numeric" placeholder="No limit" className={inputClass} />
          </div>
        </div>
        <p className="text-[11px] text-neutral-500">{draft.codeType === "SHARED" ? "The limit counts every use of the shared code." : "Each person gets their own code and it works once."} A date with no end means it does not expire.</p>
      </section>

      <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-foreground">Only for certain products (optional)</h2>
          <p className="text-[11px] text-neutral-500">Leave empty and it applies to everything. This is shown on their offer page as a condition.</p>
        </div>
        {draft.productIds.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {draft.productIds.map((id) => (
              <span key={id} className="inline-flex items-center gap-1 rounded-full border border-[#C7D1EE] bg-[#F5F8FF] py-0.5 pl-3 pr-1.5 text-xs font-semibold text-brand-700">
                {byId.get(id) ?? "Product"}
                <button type="button" onClick={() => update({ productIds: draft.productIds.filter((item) => item !== id) })} aria-label={`Remove ${byId.get(id) ?? "product"}`} className="rounded-full p-0.5 text-neutral-400 hover:bg-red-50 hover:text-red-600"><X className="size-3" /></button>
              </span>
            ))}
          </div>
        )}
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-neutral-400" />
          <Input value={query} onChange={(e) => { setQuery(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} placeholder={products.length ? "Search your products…" : "No products yet"} disabled={products.length === 0} aria-label="Search products" className={`${inputClass} pl-9`} />
          {open && matches.length > 0 && (
            <ul className="absolute z-30 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-[#DCE3F5] bg-white p-1 shadow-md">
              {matches.map((product) => (
                <li key={product.id}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { update({ productIds: [...draft.productIds, product.id] }); setQuery(""); setOpen(false) }} className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold hover:bg-[#F1F5FF]">{product.name}</button></li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <div className="max-w-xs space-y-1.5">
          <Label className="text-xs font-semibold text-neutral-700">Status</Label>
          <Select value={draft.status} onValueChange={(value) => update({ status: value as "ACTIVE" | "PAUSED" })}>
            <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
            <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
              <SelectItem value="ACTIVE" className="text-xs">Active: codes can be given and used</SelectItem>
              <SelectItem value="PAUSED" className="text-xs">Paused: codes cannot be used for now</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </section>

      <div className="flex gap-2">
        <Button asChild variant="outline" className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]"><Link href="/dashboard/offers">Cancel</Link></Button>
        <Button type="submit" disabled={pending || !draft.name.trim() || !draft.benefit.trim()} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : draft.id ? "Save changes" : "Create offer"}</Button>
      </div>
    </form>
  )
}
