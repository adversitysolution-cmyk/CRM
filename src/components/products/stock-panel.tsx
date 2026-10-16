"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, MoreHorizontal, Minus, Plus } from "lucide-react"
import { toast } from "sonner"
import { changeStock } from "@/actions/stock"
import { STOCK_STATUS_LABEL, stockStatus, type StockStatus } from "@/lib/stock"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SoldDialog } from "@/components/products/sold-dialog"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

type Reason = "RECEIVED" | "SOLD" | "RETURNED" | "REMOVED" | "CORRECTION"
export type StockRow = { id: string; label: string; stock: number; price: number | null; cost: number | null }

const DIALOG: Record<Reason, { title: string; hint: string; quantityLabel: string; noteHint: string; action: string }> = {
  RECEIVED: { title: "Stock received", hint: "New stock has arrived.", quantityLabel: "How many arrived?", noteHint: "For example: supplier invoice 1042", action: "Add to stock" },
  SOLD: { title: "Sold", hint: "Some were sold.", quantityLabel: "How many were sold?", noteHint: "For example: sold to Asha, invoice 88", action: "Record sale" },
  RETURNED: { title: "Returned", hint: "A customer returned some.", quantityLabel: "How many came back?", noteHint: "For example: returned, unopened", action: "Add back to stock" },
  REMOVED: { title: "Damaged or lost", hint: "Some can no longer be sold.", quantityLabel: "How many?", noteHint: "For example: screen cracked", action: "Remove from stock" },
  CORRECTION: { title: "Correct the count", hint: "Use this after counting what is on the shelf.", quantityLabel: "How many are there now?", noteHint: "For example: monthly count", action: "Set the count" },
}

const STATUS_STYLE: Record<StockStatus, string> = {
  IN_STOCK: "border-emerald-200 bg-emerald-50 text-emerald-700",
  LOW: "border-amber-200 bg-amber-50 text-amber-800",
  OUT: "border-red-200 bg-red-50 text-red-700",
}

export function StockPanel({ rows, lowStockAt, productName }: { rows: StockRow[]; lowStockAt: number; productName: string }) {
  const router = useRouter()
  const [target, setTarget] = React.useState<{ row: StockRow; reason: Reason } | null>(null)
  const [selling, setSelling] = React.useState<StockRow | null>(null)
  const [quantity, setQuantity] = React.useState("1")
  const [note, setNote] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()

  function open(row: StockRow, reason: Reason) {
    setTarget({ row, reason })
    setQuantity(reason === "CORRECTION" ? String(row.stock) : "1")
    setNote("")
    setError(null)
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!target) return
    setError(null)
    startTransition(async () => {
      const number = /^\d+$/.test(quantity.trim()) ? Number(quantity.trim()) : NaN
      const result = await changeStock({ variantId: target.row.id, reason: target.reason, quantity: number, note })
      if (!result.ok) {
        setError(result.message ?? "Could not change the stock")
        return
      }
      toast.success(`${target.row.label || "Stock"}: now ${result.data?.after ?? 0} (${STOCK_STATUS_LABEL[result.data?.status ?? "IN_STOCK"]})`)
      setTarget(null)
      router.refresh()
    })
  }

  const copy = target ? DIALOG[target.reason] : null

  return (
    <>
      <div className="divide-y divide-[#EEF2FB] overflow-hidden rounded-xl border border-[#E5EBFA]">
        {rows.map((row) => {
          const status = stockStatus(row.stock, lowStockAt)
          return (
            <div key={row.id} className="flex flex-wrap items-center gap-3 bg-white px-4 py-3">
              <div className="min-w-[8rem] flex-1">
                <p className="text-sm font-semibold text-foreground">{row.label || "Standard"}</p>
                <span className={`mt-1 inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[status]}`}>{STOCK_STATUS_LABEL[status]}</span>
              </div>
              <p className="w-16 text-right text-2xl font-extrabold tabular-nums text-foreground" aria-label={`${row.stock} in stock`}>{row.stock}</p>
              <div className="flex items-center gap-2">
                <Button type="button" onClick={() => open(row, "RECEIVED")} className="h-9 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"><Plus className="mr-1 size-3.5" /> Received</Button>
                <Button type="button" variant="outline" onClick={() => setSelling(row)} disabled={row.stock === 0} className="h-9 rounded-xl border-[#C7D1EE] bg-white px-3 text-xs font-semibold hover:bg-[#ECF1FF]"><Minus className="mr-1 size-3.5" /> Sold</Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="ghost" size="icon" className="size-9" aria-label={`More stock actions for ${row.label || "this version"}`}><MoreHorizontal className="size-4" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => open(row, "RETURNED")}>Returned by a customer</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => open(row, "REMOVED")} disabled={row.stock === 0}>Damaged or lost</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => open(row, "CORRECTION")}>Correct the count</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          )
        })}
      </div>

      <SoldDialog open={!!selling} onOpenChange={(next) => !next && setSelling(null)} productName={productName} versions={rows.map((row) => ({ id: row.id, label: row.label, stock: row.stock, price: row.price, cost: row.cost }))} defaultVersionId={selling?.id ?? null} />

      <Dialog open={!!target} onOpenChange={(next) => !next && setTarget(null)}>
        <DialogContent className="rounded-2xl border-[#DCE3F5] bg-white sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-foreground">{copy?.title}</DialogTitle>
            <DialogDescription className="text-neutral-600">{target?.row.label || "Standard"}. Now {target?.row.stock}. {copy?.hint}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="stock-qty" className="text-xs font-semibold text-neutral-700">{copy?.quantityLabel}</Label>
              <Input id="stock-qty" value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="numeric" autoFocus onFocus={(e) => e.target.select()} className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stock-note" className="text-xs font-semibold text-neutral-700">Note (optional)</Label>
              <Input id="stock-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={copy?.noteHint} className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm" />
            </div>
            {error && <p className="text-[11px] text-red-600">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTarget(null)} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">Cancel</Button>
              <Button type="submit" disabled={pending} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : copy?.action}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
