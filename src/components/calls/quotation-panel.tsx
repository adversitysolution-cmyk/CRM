"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { FileText, Plus, Trash2, Send, Download, Loader2, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { createQuotation, sendQuotationEmail, deleteQuotation } from "@/actions/quotations"

type QuotationLineRow = { id: string; description: string; quantity: number; unitPrice: number | string }
type QuotationRow = {
  id: string
  number: string
  status: "DRAFT" | "SENT"
  currency: string
  taxRate: number | null
  discount: number | null
  notes: string | null
  createdAt: Date
  lines: { id: string; description: string; quantity: number; unitPrice: number }[]
}

function formatMoney(n: number, currency: string) {
  return n.toLocaleString(undefined, { style: "currency", currency, maximumFractionDigits: 2 })
}

function lineTotal(lines: { quantity: number; unitPrice: number }[]) {
  return lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0)
}

export function QuotationPanel({
  leadId,
  quotations,
  allowQuotation,
}: {
  leadId: string
  quotations: QuotationRow[]
  allowQuotation: boolean
}) {
  const [createOpen, setCreateOpen] = React.useState(false)

  if (!allowQuotation) return null

  return (
    <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-neutral-900">Quotations</h3>
        <Button
          size="sm"
          onClick={() => setCreateOpen(true)}
          className="h-8 rounded-lg bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold"
        >
          <Plus className="size-3.5 mr-1" />
          New quotation
        </Button>
      </div>

      {quotations.length === 0 ? (
        <p className="text-xs text-neutral-500">No quotations yet for this lead.</p>
      ) : (
        <div className="space-y-2">
          {quotations.map((q) => (
            <QuotationRowItem key={q.id} quotation={q} />
          ))}
        </div>
      )}

      <CreateQuotationDialog leadId={leadId} open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  )
}

function QuotationRowItem({ quotation }: { quotation: QuotationRow }) {
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()
  const total = lineTotal(quotation.lines)
  const afterDiscount = Math.max(0, total - (quotation.discount ?? 0))
  const withTax = afterDiscount + (quotation.taxRate ? afterDiscount * (quotation.taxRate / 100) : 0)

  function send() {
    startTransition(async () => {
      const result = await sendQuotationEmail(quotation.id)
      if (result.ok) {
        toast.success(result.data?.status === "SENT" ? "Quotation emailed" : "Queued — email provider not connected")
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't send quotation")
      }
    })
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteQuotation(quotation.id)
      if (result.ok) router.refresh()
      else toast.error(result.message ?? "Couldn't delete quotation")
    })
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] px-3.5 py-2.5">
      <div className="flex items-center gap-2 min-w-0">
        <FileText className="size-3.5 shrink-0 text-neutral-500" />
        <div className="min-w-0">
          <p className="text-xs font-bold text-neutral-900">
            {quotation.number} · {formatMoney(withTax, quotation.currency)}
          </p>
          <p className="text-[10px] text-neutral-500">
            {quotation.status === "SENT" ? "Sent" : "Draft"} · {quotation.lines.length} item{quotation.lines.length === 1 ? "" : "s"}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <a
          href={`/api/quotations/${quotation.id}/pdf`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex size-7 items-center justify-center rounded-lg text-neutral-500 hover:bg-white hover:text-neutral-900"
        >
          <Download className="size-3.5" />
        </a>
        <Button
          size="icon"
          variant="ghost"
          disabled={pending}
          onClick={send}
          className="size-7 rounded-lg text-neutral-500 hover:bg-white hover:text-neutral-900"
        >
          {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
        </Button>
        {quotation.status === "DRAFT" && (
          <Button
            size="icon"
            variant="ghost"
            disabled={pending}
            onClick={remove}
            className="size-7 rounded-lg text-neutral-400 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="size-3.5" />
          </Button>
        )}
      </div>
    </div>
  )
}

function CreateQuotationDialog({
  leadId,
  open,
  onOpenChange,
}: {
  leadId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [lines, setLines] = React.useState<QuotationLineRow[]>([{ id: crypto.randomUUID(), description: "", quantity: 1, unitPrice: "" }])
  const [taxRate, setTaxRate] = React.useState("")
  const [discount, setDiscount] = React.useState("")
  const [notes, setNotes] = React.useState("")
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()

  const numericLines = lines.map((l) => ({ ...l, unitPrice: Number(l.unitPrice) || 0 }))
  const subtotal = lineTotal(numericLines)
  const discountNum = Number(discount) || 0
  const afterDiscount = Math.max(0, subtotal - discountNum)
  const taxRateNum = Number(taxRate) || 0
  const total = afterDiscount + afterDiscount * (taxRateNum / 100)

  function addLine() {
    setLines((prev) => [...prev, { id: crypto.randomUUID(), description: "", quantity: 1, unitPrice: "" }])
  }
  function removeLine(id: string) {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev))
  }
  function updateLine(id: string, patch: Partial<QuotationLineRow>) {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)))
  }

  function submit() {
    const validLines = numericLines.filter((l) => l.description.trim() && l.quantity > 0)
    if (validLines.length === 0) {
      toast.error("Add at least one line item")
      return
    }
    startTransition(async () => {
      const result = await createQuotation({
        leadId,
        lines: validLines.map((l) => ({ description: l.description, quantity: l.quantity, unitPrice: l.unitPrice })),
        taxRate: taxRate ? taxRateNum : undefined,
        discount: discount ? discountNum : undefined,
        notes: notes.trim() || undefined,
      })
      if (result.ok) {
        toast.success("Quotation created")
        onOpenChange(false)
        setLines([{ id: crypto.randomUUID(), description: "", quantity: 1, unitPrice: "" }])
        setTaxRate("")
        setDiscount("")
        setNotes("")
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't create quotation")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl border-[#E2DFD8] bg-white sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-neutral-900">New quotation</DialogTitle>
          <DialogDescription className="text-neutral-600">Add line items, then send it as a PDF by email.</DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {lines.map((line) => (
            <div key={line.id} className="flex items-center gap-2">
              <Input
                value={line.description}
                onChange={(e) => updateLine(line.id, { description: e.target.value })}
                placeholder="Description"
                disabled={pending}
                className="h-9 flex-1 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
              />
              <Input
                type="number"
                min={1}
                value={line.quantity}
                onChange={(e) => updateLine(line.id, { quantity: Number(e.target.value) || 1 })}
                placeholder="Qty"
                disabled={pending}
                className="h-9 w-16 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
              />
              <Input
                type="number"
                min={0}
                value={line.unitPrice}
                onChange={(e) => updateLine(line.id, { unitPrice: e.target.value })}
                placeholder="Unit price"
                disabled={pending}
                className="h-9 w-28 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
              />
              <Button
                size="icon"
                variant="ghost"
                disabled={pending || lines.length === 1}
                onClick={() => removeLine(line.id)}
                className="size-9 shrink-0 rounded-lg text-neutral-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
              >
                <X className="size-3.5" />
              </Button>
            </div>
          ))}
          <Button
            size="sm"
            variant="outline"
            onClick={addLine}
            disabled={pending}
            className="h-8 rounded-lg border-[#D8D5CD] bg-white text-[11px] font-semibold"
          >
            <Plus className="size-3 mr-1" />
            Add line
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-neutral-700">Tax rate (%)</label>
            <Input
              type="number"
              min={0}
              max={100}
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              placeholder="0"
              disabled={pending}
              className="h-9 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-neutral-700">Discount (flat)</label>
            <Input
              type="number"
              min={0}
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              placeholder="0"
              disabled={pending}
              className="h-9 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
            />
          </div>
        </div>

        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes (optional)"
          disabled={pending}
          className="min-h-16 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
        />

        <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3 text-xs space-y-1">
          <div className="flex justify-between text-neutral-600">
            <span>Subtotal</span>
            <span>{formatMoney(subtotal, "USD")}</span>
          </div>
          {discountNum > 0 && (
            <div className="flex justify-between text-neutral-600">
              <span>Discount</span>
              <span>-{formatMoney(discountNum, "USD")}</span>
            </div>
          )}
          {taxRateNum > 0 && (
            <div className="flex justify-between text-neutral-600">
              <span>Tax ({taxRateNum}%)</span>
              <span>{formatMoney(afterDiscount * (taxRateNum / 100), "USD")}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-neutral-900 pt-1 border-t border-[#E2DFD8]">
            <span>Total</span>
            <span>{formatMoney(total, "USD")}</span>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="rounded-xl border-[#D8D5CD] bg-white text-neutral-700 hover:bg-[#F4F1EA] text-xs font-semibold"
          >
            Cancel
          </Button>
          <Button
            onClick={submit}
            disabled={pending}
            className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold"
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : "Create quotation"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
