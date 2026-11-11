"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { AlertTriangle, Loader2, Send } from "lucide-react"
import { toast } from "sonner"
import { dismissAlert, previewAlert, sendAlert } from "@/actions/stock-alerts"
import { MAX_SEND_PER_ACTION, QUICK_PICKS } from "@/lib/stock-alert"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

export type ReviewPerson = { leadId: string; name: string; contact: string; wants: string; since: string; state: "ready" | "notified" | "blocked"; reason: string | null; couldBuyElsewhere: boolean; channel: "WhatsApp" | "Email" | null }

export function AlertReview({ alertId, stock, people, suggested, replyTo, closed, whatsappPreview = null, priceDrop = false }: { alertId: string; stock: number; people: ReviewPerson[]; suggested: string[]; replyTo: string; closed: boolean; whatsappPreview?: string | null; priceDrop?: boolean }) {
  const router = useRouter()
  const [selected, setSelected] = React.useState<Set<string>>(new Set(suggested))
  const [note, setNote] = React.useState("")
  const [preview, setPreview] = React.useState<{ subject: string; html: string } | null>(null)
  const [confirming, setConfirming] = React.useState(false)
  const [pending, startTransition] = React.useTransition()

  const ready = people.filter((person) => person.state === "ready")
  const chosen = people.filter((person) => selected.has(person.leadId) && person.state === "ready")

  React.useEffect(() => {
    const timer = setTimeout(async () => {
      const result = await previewAlert(alertId, note)
      if (result.ok && result.data) setPreview(result.data)
    }, note ? 500 : 0)
    return () => clearTimeout(timer)
  }, [alertId, note])

  function pickFirst(count: number) {
    setSelected(new Set(ready.slice(0, count).map((person) => person.leadId)))
  }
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
      const result = await sendAlert(alertId, chosen.map((person) => person.leadId), note)
      if (!result.ok) {
        toast.error(result.message ?? "Could not send")
        return
      }
      const data = result.data
      toast.success(`Sent to ${data?.sent ?? 0} ${data?.sent === 1 ? "person" : "people"}${data?.failed ? `. ${data.failed} could not be delivered` : ""}`)
      setSelected(new Set())
      router.refresh()
    })
  }

  function dismiss() {
    startTransition(async () => {
      const result = await dismissAlert(alertId)
      if (!result.ok) {
        toast.error(result.message ?? "Could not close")
        return
      }
      toast.success("Alert closed")
      router.push("/dashboard/products/alerts")
    })
  }

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-foreground">Who should be told?</h2>
            <p className="text-[11px] text-neutral-500">In the order they asked. People already told automatically show as told. Whoever can be reached on WhatsApp gets a WhatsApp message; everyone else gets an email.</p>
          </div>
          {!closed && ready.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-neutral-500">Choose the first</span>
              {QUICK_PICKS.filter((count) => count < ready.length).map((count) => (
                <button key={count} type="button" onClick={() => pickFirst(count)} className="rounded-full border border-[#C7D1EE] bg-white px-3 py-1 text-xs font-semibold text-neutral-700 hover:bg-[#ECF1FF]">{count}</button>
              ))}
              <button type="button" onClick={() => pickFirst(Math.min(ready.length, MAX_SEND_PER_ACTION))} className="rounded-full border border-[#C7D1EE] bg-white px-3 py-1 text-xs font-semibold text-neutral-700 hover:bg-[#ECF1FF]">{ready.length > MAX_SEND_PER_ACTION ? `${MAX_SEND_PER_ACTION} (most at once)` : "All"}</button>
              <button type="button" onClick={() => setSelected(new Set())} className="px-2 text-xs font-semibold text-neutral-500 hover:text-foreground">Clear</button>
            </div>
          )}
        </div>

        {people.length === 0 ? (
          <p className="text-xs text-neutral-500">Nobody is waiting for this version.</p>
        ) : (
          <div className="divide-y divide-[#EEF2FB] overflow-hidden rounded-xl border border-[#E5EBFA]">
            {people.map((person, index) => {
              const can = person.state === "ready" && !closed
              return (
                <label key={person.leadId} className={`flex items-start gap-3 px-4 py-3 ${can ? "cursor-pointer bg-white hover:bg-[#F8FAFF]" : "bg-[#FAFBFE]"}`}>
                  <input type="checkbox" disabled={!can} checked={selected.has(person.leadId)} onChange={() => toggle(person.leadId)} aria-label={`Tell ${person.name}`} className="mt-1 size-4 accent-[#1212C8]" />
                  <span className="w-6 pt-0.5 text-xs tabular-nums text-neutral-400">{index + 1}</span>
                  <span className="min-w-0 flex-1 text-xs">
                    <span className="font-semibold text-foreground">{person.name}</span>
                    <span className="block text-[11px] text-neutral-400">{person.contact || "No contact details"}</span>
                    <span className="block text-neutral-500">Wants: {person.wants} · asked {person.since}</span>
                  </span>
                  <span className="shrink-0 text-right text-[10px] font-semibold">
                    {person.state === "ready" && <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-emerald-700">Not told yet{person.channel ? ` · by ${person.channel}` : ""}</span>}
                    {person.state === "notified" && <span className="rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-sky-700">{person.reason}</span>}
                    {person.state === "blocked" && <span className="rounded-md border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-neutral-500">{person.reason}</span>}
                    {person.couldBuyElsewhere && person.state === "ready" && <span className="mt-1 block text-[10px] font-medium text-amber-700">Another version is in stock</span>}
                  </span>
                </label>
              )
            })}
          </div>
        )}
      </section>

      {!closed && (
        <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
          <div>
            <h2 className="text-sm font-bold text-foreground">The message</h2>
            <p className="text-[11px] text-neutral-500">{priceDrop ? "This is what they will receive. It says what the price was and what it is now." : "This is what they will receive. It says plainly that items cannot be held and go to whoever acts first."} Email replies come to <strong>{replyTo}</strong>.</p>
            {whatsappPreview && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                <p className="text-[11px] font-semibold text-emerald-800">On WhatsApp ({people.filter((person) => person.state === "ready" && person.channel === "WhatsApp").length} {people.filter((person) => person.state === "ready" && person.channel === "WhatsApp").length === 1 ? "person" : "people"}). An approved message, with their name filled in:</p>
                <p className="mt-1 whitespace-pre-wrap text-xs text-neutral-800">{whatsappPreview}</p>
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="alert-note" className="text-xs font-semibold text-neutral-700">Add a note to the email (optional)</label>
            <Textarea id="alert-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} placeholder="For example: Call us on the number below, or reply to this email, to reserve it today." className="rounded-xl border-[#C7D1EE] bg-white text-sm" />
          </div>
          {preview && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-neutral-500">Subject: <span className="text-foreground">{preview.subject}</span></p>
              <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="h-[520px] w-full rounded-xl border border-[#DCE3F5] bg-white" />
            </div>
          )}
        </section>
      )}

      {!closed && (
        <div className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-[#F8FAFF] p-5">
          {chosen.length > stock && (
            <p className="flex items-start gap-2 text-xs font-semibold text-amber-800"><AlertTriangle className="mt-0.5 size-4 shrink-0" /> Only {stock} {stock === 1 ? "is" : "are"} in stock and you chose {chosen.length} people. The others may miss out. The email says it is first come, first served.</p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" disabled={pending || chosen.length === 0} onClick={() => setConfirming(true)} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">
              {pending ? <Loader2 className="size-4 animate-spin" /> : <><Send className="mr-1.5 size-3.5" /> {chosen.length === 0 ? "Choose who to tell" : `Send to ${chosen.length} ${chosen.length === 1 ? "person" : "people"}`}</>}
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={dismiss} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">Close this alert without sending</Button>
          </div>
        </div>
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send to {chosen.length} {chosen.length === 1 ? "person" : "people"}?</AlertDialogTitle>
            <AlertDialogDescription>
              {chosen.map((person) => person.name).join(", ")}. The messages will go out now and cannot be taken back.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not yet</AlertDialogCancel>
            <AlertDialogAction onClick={send}>Send now</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
