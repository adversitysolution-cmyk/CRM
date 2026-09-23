"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { format } from "date-fns"
import { Wallet, Plus, Loader2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { createPayment } from "@/actions/payments"

type PaymentRow = {
  id: string
  amount: number
  currency: string
  method: string
  reference: string | null
  receivedAt: Date
}

const METHOD_OPTIONS = [
  { value: "CASH", label: "Cash" },
  { value: "CARD", label: "Card" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "UPI", label: "UPI" },
  { value: "OTHER", label: "Other" },
] as const

function formatMoney(n: number, currency: string) {
  return n.toLocaleString(undefined, { style: "currency", currency, maximumFractionDigits: 2 })
}

export function PaymentPanel({
  leadId,
  payments,
  allowPayment,
}: {
  leadId: string
  payments: PaymentRow[]
  allowPayment: boolean
}) {
  const [open, setOpen] = React.useState(false)

  if (!allowPayment) return null

  const total = payments.reduce((sum, p) => sum + p.amount, 0)

  return (
    <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-neutral-900">Payments</h3>
        <Button
          size="sm"
          onClick={() => setOpen(true)}
          className="h-8 rounded-lg bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold"
        >
          <Plus className="size-3.5 mr-1" />
          Record payment
        </Button>
      </div>

      {payments.length === 0 ? (
        <p className="text-xs text-neutral-500">No payments recorded for this lead.</p>
      ) : (
        <div className="space-y-2">
          {payments.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] px-3.5 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <Wallet className="size-3.5 shrink-0 text-emerald-600" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-neutral-900">{formatMoney(p.amount, p.currency)}</p>
                  <p className="text-[10px] text-neutral-500">
                    {p.method.replace(/_/g, " ").toLowerCase()} · {format(p.receivedAt, "MMM d, yyyy")}
                    {p.reference && ` · ref ${p.reference}`}
                  </p>
                </div>
              </div>
            </div>
          ))}
          <p className="text-[11px] font-semibold text-neutral-600 text-right pt-1">
            Total received: {formatMoney(total, payments[0]?.currency ?? "USD")}
          </p>
        </div>
      )}

      <RecordPaymentDialog leadId={leadId} open={open} onOpenChange={setOpen} />
    </div>
  )
}

function RecordPaymentDialog({
  leadId,
  open,
  onOpenChange,
}: {
  leadId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [amount, setAmount] = React.useState("")
  const [method, setMethod] = React.useState<(typeof METHOD_OPTIONS)[number]["value"]>("CASH")
  const [reference, setReference] = React.useState("")
  const [notes, setNotes] = React.useState("")
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()

  function submit() {
    const amountNum = Number(amount)
    if (!amount || amountNum <= 0) {
      toast.error("Enter an amount greater than 0")
      return
    }
    startTransition(async () => {
      const result = await createPayment({
        leadId,
        amount: amountNum,
        method,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      })
      if (result.ok) {
        toast.success("Payment recorded")
        onOpenChange(false)
        setAmount("")
        setReference("")
        setNotes("")
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't record payment")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl border-[#E2DFD8] bg-white sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-neutral-900">Record a payment</DialogTitle>
          <DialogDescription className="text-neutral-600">
            No receipt upload yet — record the amount and method now, attach a receipt once file storage is set up.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-neutral-700">Amount</label>
              <Input
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                disabled={pending}
                className="h-9 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-neutral-700">Method</label>
              <Select value={method} onValueChange={(v) => setMethod(v as typeof method)}>
                <SelectTrigger className="h-9 w-full rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-[#E2DFD8] bg-white shadow-md">
                  {METHOD_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs text-neutral-800 focus:bg-neutral-100">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-neutral-700">Reference (optional)</label>
            <Input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Transaction ID, cheque number, etc."
              disabled={pending}
              className="h-9 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
            />
          </div>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            disabled={pending}
            className="min-h-14 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
          />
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
            {pending ? <Loader2 className="size-4 animate-spin" /> : "Record payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
