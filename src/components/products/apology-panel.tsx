"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2, Send } from "lucide-react"
import { toast } from "sonner"
import { sendApologies } from "@/actions/offers"
import { MAX_SEND_PER_ACTION } from "@/lib/stock-alert"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export type ApologyPerson = { leadId: string; name: string; contact: string; told: boolean; alreadyApologised: boolean }

/** After something sold out: say sorry to the people who asked, with an offer of their own. Only possible while it is out of stock. */
export function ApologyPanel({ alertId, productTitle, people, offers }: { alertId: string; productTitle: string; people: ApologyPerson[]; offers: { id: string; name: string; benefit: string }[] }) {
  const router = useRouter()
  const available = people.filter((person) => !person.alreadyApologised)
  const [selected, setSelected] = React.useState<Set<string>>(new Set(available.filter((person) => person.told).map((person) => person.leadId)))
  const [offerId, setOfferId] = React.useState(offers[0]?.id ?? "")
  const [note, setNote] = React.useState("")
  const [confirming, setConfirming] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  const chosen = available.filter((person) => selected.has(person.leadId)).slice(0, MAX_SEND_PER_ACTION)

  function toggle(leadId: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(leadId)) next.delete(leadId)
      else next.add(leadId)
      return next
    })
  }
  function send() {
    setConfirming(false)
    startTransition(async () => {
      const result = await sendApologies({ alertId, offerId, leadIds: chosen.map((person) => person.leadId), note })
      if (!result.ok) {
        toast.error(result.message ?? "Could not send")
        return
      }
      toast.success(`Sent to ${result.data?.sent ?? 0}${result.data?.failed ? `. ${result.data.failed} could not be delivered` : ""}${result.data?.skipped ? `. ${result.data.skipped} skipped` : ""}`)
      setSelected(new Set())
      router.refresh()
    })
  }

  return (
    <section className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-2xs">
      <div>
        <h2 className="text-sm font-bold text-foreground">It sold out. Say sorry with an offer</h2>
        <p className="text-[11px] text-neutral-600">{productTitle} is out of stock again. People who were told, or who are still waiting, can get a short apology and an offer of their own. Nothing is sent until you press Send.</p>
      </div>
      {offers.length === 0 ? (
        <p className="text-xs text-neutral-700">You need an offer first. <Link href="/dashboard/offers/new" className="font-semibold text-brand underline">Create one</Link>, then come back here.</p>
      ) : available.length === 0 ? (
        <p className="text-xs text-neutral-600">Everyone who can be emailed has already had an apology for this alert.</p>
      ) : (
        <>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-neutral-700">Which offer?</p>
            <Select value={offerId} onValueChange={setOfferId}>
              <SelectTrigger className="h-10 max-w-md rounded-xl border-[#C7D1EE] bg-white text-sm"><SelectValue /></SelectTrigger>
              <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">{offers.map((offer) => <SelectItem key={offer.id} value={offer.id} className="text-xs">{offer.name}: {offer.benefit}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="divide-y divide-[#F1E7C8] overflow-hidden rounded-xl border border-[#F1E7C8] bg-white">
            {available.map((person) => (
              <label key={person.leadId} className="flex cursor-pointer items-start gap-3 px-4 py-2.5 hover:bg-[#FFFBF0]">
                <input type="checkbox" checked={selected.has(person.leadId)} onChange={() => toggle(person.leadId)} aria-label={`Apologise to ${person.name}`} className="mt-0.5 size-4 accent-[#1212C8]" />
                <span className="flex-1 text-xs"><span className="font-semibold text-foreground">{person.name}</span><span className="block text-[11px] text-neutral-400">{person.contact}</span></span>
                <span className="text-[10px] font-semibold text-neutral-500">{person.told ? "Was told it was back" : "Never told"}</span>
              </label>
            ))}
          </div>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} placeholder="A short note (optional), for example: Thank you for waiting. We will tell you first when more arrive." className="rounded-xl border-[#C7D1EE] bg-white text-sm" />
          <Button type="button" disabled={pending || chosen.length === 0 || !offerId} onClick={() => setConfirming(true)} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <><Send className="mr-1.5 size-3.5" /> {chosen.length === 0 ? "Choose who to apologise to" : `Send to ${chosen.length} ${chosen.length === 1 ? "person" : "people"}`}</>}
          </Button>
        </>
      )}
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send an apology to {chosen.length} {chosen.length === 1 ? "person" : "people"}?</AlertDialogTitle>
            <AlertDialogDescription>{chosen.map((person) => person.name).join(", ")}. Each gets their own offer code by email. This cannot be taken back.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Not yet</AlertDialogCancel><AlertDialogAction onClick={send}>Send now</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
