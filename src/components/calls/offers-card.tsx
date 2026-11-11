"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Ticket } from "lucide-react"
import { toast } from "sonner"
import { giveOffer } from "@/actions/offers"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export type OfferChoice = { id: string; name: string; benefit: string }
export type CodeLine = { id: string; code: string; offerName: string; status: "ISSUED" | "REDEEMED" | "VOID"; whenLabel: string }

/** Offers this customer was given, and a way to give another. Nothing is emailed unless the box is ticked. */
export function OffersCard({ leadId, hasEmail, offers, codes }: { leadId: string; hasEmail: boolean; offers: OfferChoice[]; codes: CodeLine[] }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [offerId, setOfferId] = React.useState(offers[0]?.id ?? "")
  const [sendEmail, setSendEmail] = React.useState(false)
  const [note, setNote] = React.useState("")
  const [issued, setIssued] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()

  function give() {
    startTransition(async () => {
      const result = await giveOffer({ leadId, offerId, sendEmail, note })
      if (!result.ok || !result.data) {
        toast.error(result.ok ? "Could not give the offer" : (result.message ?? "Could not give the offer"))
        return
      }
      setIssued(result.data.code)
      if (sendEmail) {
        if (result.data.emailed) toast.success("Code emailed")
        else toast.error(result.data.emailMessage ?? "The email could not be sent")
      }
      router.refresh()
    })
  }

  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-base font-bold text-foreground">Offers</h3>
        <Button type="button" variant="outline" size="sm" disabled={offers.length === 0} onClick={() => { setIssued(null); setSendEmail(false); setNote(""); setOpen(true) }} title={offers.length === 0 ? "Create an offer first" : undefined} className="h-8 rounded-lg border-[#C7D1EE] bg-white text-[11px] font-semibold hover:bg-[#ECF1FF]"><Ticket className="mr-1 size-3" /> Give an offer</Button>
      </div>
      {codes.length === 0 ? <p className="text-xs text-neutral-500">{offers.length === 0 ? "No offers yet. Create one from the Offers page." : "No offers given to this customer yet."}</p> : (
        <ul className="space-y-2.5 text-xs">
          {codes.map((line) => (
            <li key={line.id} className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="font-semibold text-foreground">{line.offerName}</p><p className="font-mono text-[11px] tracking-wide text-neutral-500">{line.code} · {line.whenLabel}</p></div>
              <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${line.status === "REDEEMED" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : line.status === "VOID" ? "border-neutral-200 bg-neutral-50 text-neutral-500" : "border-sky-200 bg-sky-50 text-sky-700"}`}>{line.status === "REDEEMED" ? "Used" : line.status === "VOID" ? "Cancelled" : "Not used yet"}</span>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border-[#DCE3F5] bg-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground">Give an offer</DialogTitle>
            <DialogDescription className="text-neutral-600">They get their own code. It works once.</DialogDescription>
          </DialogHeader>
          {issued ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-neutral-700">Their code</p>
              <p className="rounded-xl bg-[#F5F8FF] px-4 py-3 text-center font-mono text-2xl font-bold tracking-widest text-brand">{issued}</p>
              <p className="text-[11px] text-neutral-500">Tell them this code, or email it. When they show it, check it under Offers, Check a code.</p>
              <DialogFooter><Button type="button" onClick={() => setOpen(false)} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">Done</Button></DialogFooter>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-neutral-700">Which offer?</Label>
                <Select value={offerId} onValueChange={setOfferId}>
                  <SelectTrigger className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">{offers.map((offer) => <SelectItem key={offer.id} value={offer.id} className="text-xs">{offer.name}: {offer.benefit}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <label className={`flex items-start gap-2 text-xs ${hasEmail ? "cursor-pointer text-neutral-700" : "text-neutral-400"}`}>
                <input type="checkbox" checked={sendEmail} disabled={!hasEmail} onChange={(e) => setSendEmail(e.target.checked)} className="mt-0.5 accent-[#1212C8]" />
                <span>Email them the code now{hasEmail ? "" : " (they have no email address)"}</span>
              </label>
              {sendEmail && (
                <div className="space-y-1.5">
                  <Label htmlFor="offer-note" className="text-xs font-semibold text-neutral-700">A note in the email (optional)</Label>
                  <Input id="offer-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm" />
                </div>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">Cancel</Button>
                <Button type="button" disabled={pending || !offerId} onClick={give} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : sendEmail ? "Give and email" : "Give offer"}</Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
