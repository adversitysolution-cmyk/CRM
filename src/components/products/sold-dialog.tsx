"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Search } from "lucide-react"
import { toast } from "sonner"
import { recordSale, searchCustomers } from "@/actions/sales"
import { previewScratchCode, type ScratchPreview } from "@/actions/scratch-cards"
import { formatINR } from "@/lib/currency"
import { parsePrice } from "@/lib/product"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export type SaleVersion = { id: string; label: string; stock: number; price: number | null; cost: number | null }
export type SaleCustomer = { id: string; name: string; contact: string }

const inputClass = "h-10 rounded-xl border-[#C7D1EE] bg-white text-sm"

/**
 * Records a sale. The money value is saved whoever the buyer is: a customer in LeadHub (who then leaves the waiting list)
 * or someone who is not (a walk-in or a bulk order). The stock goes down by the same amount, in one step.
 */
export function SoldDialog({
  open,
  onOpenChange,
  productName,
  versions,
  defaultVersionId = null,
  customer = null,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  productName: string
  versions: SaleVersion[]
  defaultVersionId?: string | null
  /** When opened from a customer's row, that customer is already chosen. */
  customer?: SaleCustomer | null
}) {
  const router = useRouter()
  const firstWithStock = versions.find((version) => version.stock > 0) ?? versions[0]
  const [versionId, setVersionId] = React.useState(defaultVersionId ?? firstWithStock?.id ?? "")
  const [quantity, setQuantity] = React.useState("1")
  const [price, setPrice] = React.useState("")
  const [priceTouched, setPriceTouched] = React.useState(false)
  const [mode, setMode] = React.useState<"crm" | "other">(customer ? "crm" : "other")
  const [chosen, setChosen] = React.useState<SaleCustomer | null>(customer)
  const [query, setQuery] = React.useState("")
  const [results, setResults] = React.useState<SaleCustomer[]>([])
  const [buyerLabel, setBuyerLabel] = React.useState("")
  const [note, setNote] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()
  const [scratchInput, setScratchInput] = React.useState("")
  const [scratchPreview, setScratchPreview] = React.useState<ScratchPreview | null>(null)
  const [scratchError, setScratchError] = React.useState<string | null>(null)
  const [checkingScratch, startScratchCheck] = React.useTransition()

  const version = versions.find((item) => item.id === versionId) ?? firstWithStock
  const count = /^\d+$/.test(quantity.trim()) ? Number(quantity.trim()) : 0

  // Each time it opens, start fresh for this product and buyer.
  React.useEffect(() => {
    if (!open) return
    const start = versions.find((item) => item.id === defaultVersionId) ?? versions.find((item) => item.stock > 0) ?? versions[0]
    setVersionId(start?.id ?? "")
    setQuantity("1")
    setPrice(start?.price === null || start?.price === undefined ? "" : String(start.price))
    setPriceTouched(false)
    setMode(customer ? "crm" : "other")
    setChosen(customer)
    setQuery("")
    setResults([])
    setBuyerLabel("")
    setNote("")
    setError(null)
    setScratchInput("")
    setScratchPreview(null)
    setScratchError(null)
    // Only when it opens: later changes to these props must not wipe what has been typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // The price follows the version chosen, until it is typed over.
  React.useEffect(() => {
    if (!priceTouched && version) setPrice(version.price === null ? "" : String(version.price))
  }, [version, priceTouched])

  React.useEffect(() => {
    if (mode !== "crm" || chosen || query.trim().length < 2) return setResults([])
    const timer = setTimeout(async () => {
      const response = await searchCustomers(query)
      if (response.ok && response.data) setResults(response.data)
    }, 250)
    return () => clearTimeout(timer)
  }, [query, mode, chosen])

  const parsedPrice = parsePrice(price)
  const total = parsedPrice.ok && parsedPrice.price !== null ? parsedPrice.price * count : null
  const profit = parsedPrice.ok && parsedPrice.price !== null && version?.cost !== null && version?.cost !== undefined ? count * (parsedPrice.price - version.cost) : null

  // A preview is only true for the sale it was checked against, so it is dropped when the sale changes. Submitting checks again anyway.
  React.useEffect(() => {
    setScratchPreview(null)
  }, [count, price, chosen, versionId])

  function checkScratch() {
    setScratchError(null)
    if (!chosen) return setScratchError("Choose the customer first")
    startScratchCheck(async () => {
      const response = await previewScratchCode({ code: scratchInput, leadId: chosen.id, variantId: version?.id ?? "", saleTotal: total })
      if (response.ok) {
        if (response.data) setScratchPreview(response.data)
      } else {
        setScratchError(response.message ?? "That card could not be used")
      }
    })
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    if (!version) return
    if (mode === "crm" && !chosen) return setError("Search for the customer, or choose “Someone else”")
    startTransition(async () => {
      const result = await recordSale({
        variantId: version.id,
        quantity: count,
        unitPrice: price.trim() === "" ? null : price,
        leadId: mode === "crm" ? chosen?.id : null,
        buyerLabel: mode === "other" ? buyerLabel : "",
        note,
        scratchCode: mode === "crm" ? scratchInput.trim() : "",
      })
      if (!result.ok) {
        setError(result.message ?? "Could not record the sale")
        return
      }
      const money = result.data?.total === null || result.data?.total === undefined ? "" : ` for ${formatINR(result.data.total, { maximumFractionDigits: 0 })}`
      toast.success(`Sold ${count}${money}. ${result.data?.after ?? 0} left`)
      onOpenChange(false)
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-[#DCE3F5] bg-white sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-foreground">Record a sale</DialogTitle>
          <DialogDescription className="text-neutral-600">{productName}. The stock goes down by the same amount.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {versions.length > 1 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-neutral-700">Which version?</Label>
              <Select value={version?.id} onValueChange={setVersionId}>
                <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                  {versions.map((item) => <SelectItem key={item.id} value={item.id} disabled={item.stock === 0} className="text-xs">{item.label || "Standard"} ({item.stock} in stock)</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sale-qty" className="text-xs font-semibold text-neutral-700">How many?</Label>
              <Input id="sale-qty" value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="numeric" autoFocus onFocus={(e) => e.target.select()} className={inputClass} />
              {version && <p className="text-[11px] text-neutral-500">{version.stock} in stock</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sale-price" className="text-xs font-semibold text-neutral-700">Price of one (₹)</Label>
              <Input id="sale-price" value={price} onChange={(e) => { setPrice(e.target.value); setPriceTouched(true) }} inputMode="decimal" placeholder="Not entered" className={inputClass} />
              <p className="text-[11px] text-neutral-500">Change it if you gave a discount.</p>
            </div>
          </div>

          {total !== null && count > 0 && (
            <p className="rounded-xl bg-[#F5F8FF] px-3 py-2 text-xs font-semibold text-[#243053]">
              {scratchPreview && scratchPreview.newTotal !== null ? (
                <>
                  <span className="line-through opacity-60">{formatINR(total, { maximumFractionDigits: 0 })}</span> {formatINR(scratchPreview.newTotal, { maximumFractionDigits: 0 })}
                  <span className="text-emerald-700"> · {scratchPreview.campaignName} applied</span>
                </>
              ) : (
                <>Total {formatINR(total, { maximumFractionDigits: 0 })}</>
              )}
              {profit !== null && <span className={profit >= 0 ? "text-emerald-700" : "text-red-700"}> · Profit {formatINR(profit, { maximumFractionDigits: 0 })}</span>}
            </p>
          )}

          <fieldset className="space-y-2">
            <legend className="mb-1 text-xs font-semibold text-neutral-700">Who bought it?</legend>
            <label className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-xs ${mode === "crm" ? "border-brand bg-[#F5F8FF]" : "border-[#E5EBFA]"}`}>
              <input type="radio" name="buyer" checked={mode === "crm"} onChange={() => setMode("crm")} className="accent-[#1212C8]" />
              <span className="font-semibold text-foreground">A customer in LeadHub</span>
            </label>
            {mode === "crm" && (
              <div className="space-y-2 pl-1">
                {chosen ? (
                  <div className="flex items-center justify-between rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs">
                    <span><span className="font-semibold text-foreground">{chosen.name}</span><span className="block text-[11px] text-neutral-400">{chosen.contact}</span></span>
                    {!customer && <button type="button" onClick={() => setChosen(null)} className="text-[11px] font-semibold text-brand hover:underline">Change</button>}
                  </div>
                ) : (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-3 size-4 text-neutral-400" />
                    <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, email or phone" aria-label="Search customers" className={`${inputClass} pl-9`} />
                    {results.length > 0 && (
                      <ul className="absolute z-30 mt-1 max-h-52 w-full overflow-auto rounded-xl border border-[#DCE3F5] bg-white p-1 shadow-md">
                        {results.map((item) => (
                          <li key={item.id}>
                            <button type="button" onClick={() => { setChosen(item); setResults([]) }} className="w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-[#F1F5FF]"><span className="font-semibold text-foreground">{item.name}</span><span className="block text-[11px] text-neutral-400">{item.contact}</span></button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
            <label className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-xs ${mode === "other" ? "border-brand bg-[#F5F8FF]" : "border-[#E5EBFA]"}`}>
              <input type="radio" name="buyer" checked={mode === "other"} onChange={() => setMode("other")} className="accent-[#1212C8]" />
              <span><span className="font-semibold text-foreground">Someone else</span><span className="block text-[11px] text-neutral-500">A walk-in, a shop, or a bulk order. The money is still counted.</span></span>
            </label>
            {mode === "other" && <Input value={buyerLabel} onChange={(e) => setBuyerLabel(e.target.value)} maxLength={80} placeholder="Name or note (optional), for example: ABC Traders, bulk order" aria-label="Who bought it" className={inputClass} />}
          </fieldset>

          {mode === "crm" && chosen && (
            <div className="space-y-1.5">
              <Label htmlFor="sale-scratch" className="text-xs font-semibold text-neutral-700">Scratch card or coupon code (optional)</Label>
              <div className="flex gap-2">
                <Input id="sale-scratch" value={scratchInput} onChange={(e) => { setScratchInput(e.target.value); setScratchError(null) }} placeholder="For example: K7QM-4TX9" maxLength={40} autoCapitalize="characters" className={`${inputClass} font-mono tracking-wider`} />
                <Button type="button" variant="outline" onClick={checkScratch} disabled={checkingScratch || scratchInput.trim() === ""} className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold hover:bg-[#ECF1FF]">
                  {checkingScratch ? <Loader2 className="size-4 animate-spin" /> : "Apply"}
                </Button>
              </div>
              {scratchError && <p className="text-[11px] text-red-600">{scratchError}</p>}
              {scratchPreview && <p className="text-[11px] text-emerald-700">{scratchPreview.prize}. Takes off {formatINR(scratchPreview.discount, { maximumFractionDigits: 0 })}.</p>}
              <p className="text-[11px] text-neutral-500">Only works for {chosen.name}. Cards cannot be used by anyone else.</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="sale-note" className="text-xs font-semibold text-neutral-700">Note (optional)</Label>
            <Input id="sale-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="For example: invoice 1042" className={inputClass} />
          </div>
          {error && <p className="text-[11px] text-red-600">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">Cancel</Button>
            <Button type="submit" disabled={pending || count < 1} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : "Record sale"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
