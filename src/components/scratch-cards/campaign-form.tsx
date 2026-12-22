"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { saveScratchCampaign, setScratchCampaignStatus } from "@/actions/scratch-cards"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"

export type TierDraft = { budgetMin: string; budgetMax: string; discountMin: string; discountMax: string }

export type CampaignDraft = {
  id?: string
  productId: string | null
  tiers: TierDraft[]
  name: string
  headline: string
  prize: string
  terms: string
  discountType: "PERCENT" | "AMOUNT"
  discountMin: string
  discountMax: string
  theme: "CLASSIC" | "CHRISTMAS"
  startsOn: string
  endsOn: string
  status: "ACTIVE" | "PAUSED"
}

const inputClass = "h-10 rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground"
const selectClass = "h-10 w-full rounded-xl border border-[#C7D1EE] bg-white px-3 text-sm text-foreground"

/** Create or edit a scratch-card campaign. This is the content the customer sees on their card, and the discount the counter applies. */
export function CampaignForm({ initial, products }: { initial: CampaignDraft; products: { id: string; name: string }[] }) {
  const router = useRouter()
  const [draft, setDraft] = React.useState(initial)
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()
  const update = (patch: Partial<CampaignDraft>) => setDraft((current) => ({ ...current, ...patch }))
  const hasTiers = draft.tiers.length > 0
  const updateTier = (index: number, patch: Partial<TierDraft>) => setDraft((current) => ({ ...current, tiers: current.tiers.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)) }))

  function save(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const result = await saveScratchCampaign({ ...draft })
      if (!result.ok) {
        setError(result.message ?? "Could not save the campaign")
        return
      }
      toast.success(draft.id ? "Campaign saved" : "Campaign created")
      if (!draft.id && result.data) router.push(`/dashboard/scratch-cards/${result.data.id}`)
      else router.refresh()
    })
  }

  return (
    <form onSubmit={save} className="space-y-6" noValidate>
      <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h2 className="text-sm font-bold text-foreground">What the card says</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sc-name" className="text-xs font-semibold text-neutral-700">Campaign name</Label>
            <Input id="sc-name" value={draft.name} onChange={(e) => update({ name: e.target.value })} maxLength={80} placeholder="For example: Diwali welcome" className={inputClass} />
            <p className="text-[11px] text-neutral-500">Only you see this name.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sc-headline" className="text-xs font-semibold text-neutral-700">Headline on the card</Label>
            <Input id="sc-headline" value={draft.headline} onChange={(e) => update({ headline: e.target.value })} maxLength={60} placeholder="Scratch to win" className={inputClass} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sc-prize" className="text-xs font-semibold text-neutral-700">What the customer wins</Label>
          <Input id="sc-prize" value={draft.prize} onChange={(e) => update({ prize: e.target.value })} maxLength={160} placeholder="10% off your purchase" className={inputClass} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sc-terms" className="text-xs font-semibold text-neutral-700">Terms (optional)</Label>
          <Textarea id="sc-terms" value={draft.terms} onChange={(e) => update({ terms: e.target.value })} maxLength={2000} rows={3} placeholder="Valid on one purchase. Cannot be combined with other offers." className="rounded-xl border-[#C7D1EE] bg-white text-sm" />
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h2 className="text-sm font-bold text-foreground">Who it is for</h2>
        <div className="space-y-1.5">
          <Label htmlFor="sc-product" className="text-xs font-semibold text-neutral-700">Product</Label>
          <select id="sc-product" value={draft.productId ?? ""} onChange={(e) => update({ productId: e.target.value || null })} className={selectClass}>
            <option value="">All products (general campaign)</option>
            {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
          </select>
          <p className="text-[11px] text-neutral-500">Pick one laptop or product to run a campaign for it alone. Its cards work only on that product, and only for customers who asked about it.</p>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-neutral-700">Budget tiers (optional)</h3>
            <Button type="button" variant="outline" onClick={() => update({ tiers: [...draft.tiers, { budgetMin: "", budgetMax: "", discountMin: "", discountMax: "" }], discountType: "AMOUNT" })} className="h-8 rounded-lg border-[#C7D1EE] bg-white px-3 text-xs font-semibold hover:bg-[#ECF1FF]">Add a tier</Button>
          </div>
          <p className="text-[11px] text-neutral-500">A telecaller enters the customer&apos;s budget. The matching tier sets a random rupee discount inside its range. Example: budget ₹15,000 to ₹25,000 gives ₹1,500 to ₹2,000 off. Tiers give rupee amounts, so the type is set to fixed amount.</p>
          {draft.tiers.map((tier, index) => (
            <div key={index} className="grid gap-2 rounded-xl border border-[#E5EBFA] p-3 sm:grid-cols-5">
              <Input aria-label={`Tier ${index + 1} smallest budget`} value={tier.budgetMin} onChange={(e) => updateTier(index, { budgetMin: e.target.value })} inputMode="decimal" placeholder="Budget from ₹" className={inputClass} />
              <Input aria-label={`Tier ${index + 1} largest budget`} value={tier.budgetMax} onChange={(e) => updateTier(index, { budgetMax: e.target.value })} inputMode="decimal" placeholder="Budget to ₹" className={inputClass} />
              <Input aria-label={`Tier ${index + 1} smallest discount`} value={tier.discountMin} onChange={(e) => updateTier(index, { discountMin: e.target.value })} inputMode="decimal" placeholder="Off from ₹" className={inputClass} />
              <Input aria-label={`Tier ${index + 1} largest discount`} value={tier.discountMax} onChange={(e) => updateTier(index, { discountMax: e.target.value })} inputMode="decimal" placeholder="Off to ₹" className={inputClass} />
              <Button type="button" variant="outline" onClick={() => update({ tiers: draft.tiers.filter((_, i) => i !== index) })} className="h-10 rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold text-red-700 hover:bg-red-50">Remove</Button>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h2 className="text-sm font-bold text-foreground">How much it takes off at the counter</h2>
        {hasTiers ? (
          <p className="text-[11px] text-neutral-500">The budget tiers above set the discount, so the single range is not used.</p>
        ) : (
        <>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="sc-type" className="text-xs font-semibold text-neutral-700">Discount type</Label>
            <select id="sc-type" value={draft.discountType} onChange={(e) => update({ discountType: e.target.value as CampaignDraft["discountType"] })} className={selectClass}>
              <option value="PERCENT">Percentage off the sale</option>
              <option value="AMOUNT">Fixed amount off the sale (₹)</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sc-min" className="text-xs font-semibold text-neutral-700">Smallest {draft.discountType === "PERCENT" ? "%" : "₹"}</Label>
            <Input id="sc-min" value={draft.discountMin} onChange={(e) => update({ discountMin: e.target.value })} inputMode="decimal" placeholder={draft.discountType === "PERCENT" ? "5" : "100"} className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sc-max" className="text-xs font-semibold text-neutral-700">Largest {draft.discountType === "PERCENT" ? "%" : "₹"}</Label>
            <Input id="sc-max" value={draft.discountMax} onChange={(e) => update({ discountMax: e.target.value })} inputMode="decimal" placeholder={draft.discountType === "PERCENT" ? "30" : "500"} className={inputClass} />
          </div>
        </div>
        <p className="text-[11px] text-neutral-500">Each customer&apos;s card gets a random discount between these two numbers. They see it when they scratch the card.</p>
        </>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="sc-theme" className="text-xs font-semibold text-neutral-700">Look of the card and the sign-up page</Label>
          <select id="sc-theme" value={draft.theme} onChange={(e) => update({ theme: e.target.value as CampaignDraft["theme"] })} className={selectClass}>
            <option value="CLASSIC">Classic</option>
            <option value="CHRISTMAS">Christmas</option>
          </select>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h2 className="text-sm font-bold text-foreground">When it runs</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="sc-starts" className="text-xs font-semibold text-neutral-700">Starts on (optional)</Label>
            <Input id="sc-starts" type="date" value={draft.startsOn} onChange={(e) => update({ startsOn: e.target.value })} className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sc-ends" className="text-xs font-semibold text-neutral-700">Ends on (optional)</Label>
            <Input id="sc-ends" type="date" value={draft.endsOn} onChange={(e) => update({ endsOn: e.target.value })} className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sc-status" className="text-xs font-semibold text-neutral-700">Status</Label>
            <select id="sc-status" value={draft.status} onChange={(e) => update({ status: e.target.value as CampaignDraft["status"] })} className={selectClass}>
              <option value="ACTIVE">Active: gives cards to new customers</option>
              <option value="PAUSED">Paused</option>
            </select>
          </div>
        </div>
        <p className="text-[11px] text-neutral-500">Only one campaign can be active at a time. A new customer gets a card from the active campaign when they register with their phone number. Each phone number gets one card per campaign.</p>
      </section>

      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending} className="h-10 rounded-xl bg-brand px-5 text-xs font-semibold text-white hover:bg-brand-700">
          {pending ? <Loader2 className="size-4 animate-spin" /> : draft.id ? "Save campaign" : "Create campaign"}
        </Button>
        <Button asChild variant="outline" className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold hover:bg-[#ECF1FF]"><Link href="/dashboard/scratch-cards">Back</Link></Button>
      </div>
    </form>
  );
}

/** Pause, resume or archive a campaign. Archived campaigns stop issuing and cannot be used at the counter. */
export function CampaignStatusControls({ campaignId, status }: { campaignId: string; status: "ACTIVE" | "PAUSED" | "ARCHIVED" }) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  function change(next: "ACTIVE" | "PAUSED" | "ARCHIVED") {
    startTransition(async () => {
      const result = await setScratchCampaignStatus(campaignId, next)
      if (!result.ok) {
        toast.error(result.message ?? "Could not change the status")
        return
      }
      toast.success(next === "ACTIVE" ? "Campaign is active" : next === "PAUSED" ? "Campaign paused" : "Campaign archived")
      router.refresh()
    })
  }
  if (status === "ARCHIVED") return <p className="text-xs text-neutral-500">Archived. Its cards no longer work at the counter.</p>
  return (
    <div className="flex flex-wrap gap-2">
      {status === "ACTIVE" ? (
        <Button type="button" disabled={pending} onClick={() => change("PAUSED")} variant="outline" className="h-9 rounded-xl border-[#C7D1EE] bg-white px-3 text-xs font-semibold hover:bg-[#ECF1FF]">Pause</Button>
      ) : (
        <Button type="button" disabled={pending} onClick={() => change("ACTIVE")} className="h-9 rounded-xl bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-700">Make active</Button>
      )}
      <Button type="button" disabled={pending} onClick={() => change("ARCHIVED")} variant="outline" className="h-9 rounded-xl border-[#C7D1EE] bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50">Archive</Button>
    </div>
  )
}
