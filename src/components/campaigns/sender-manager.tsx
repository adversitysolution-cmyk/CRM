"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, Loader2, MailCheck, Plus, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createCampaignSender, requestSenderVerification, verifyCampaignSender } from "@/actions/campaign-setup"

export type ManagedSender = { id: string; name: string; email: string; verified: boolean }
type Sender = ManagedSender

/**
 * Lists a workspace's senders and lets the user add one and verify its mailbox
 * with an emailed code. Used by campaigns and journeys; what "choosing" a
 * sender means is up to the caller.
 */
export function SenderManager({ initialSenders, selectedSenderId, chooseLabel = "Use sender", onChoose }: {
  initialSenders: Sender[]; selectedSenderId: string | null; chooseLabel?: string; onChoose: (sender: Sender) => Promise<boolean>
}) {
  const [senders, setSenders] = React.useState(initialSenders)
  const [selected, setSelected] = React.useState(selectedSenderId)
  const [adding, setAdding] = React.useState(false)
  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [codes, setCodes] = React.useState<Record<string, string>>({})
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()
  React.useEffect(() => setSenders(initialSenders), [initialSenders])
  function add(event: React.FormEvent) {
    event.preventDefault()
    startTransition(async () => {
      const result = await createCampaignSender({ name, email })
      if (!result.ok || !result.data) { toast.error("message" in result ? result.message ?? "Could not add sender" : "Could not add sender"); return }
      const sender = { id: result.data.id, name: name.trim(), email: email.trim().toLowerCase(), verified: false }
      setSenders((list) => [...list, sender]); setAdding(false); setName(""); setEmail("")
      toast.success("Sender added. Send a code to verify the mailbox")
    })
  }
  function request(id: string) {
    startTransition(async () => { const result = await requestSenderVerification(id); if (result.ok) toast.success("Verification code sent"); else toast.error(result.message ?? "Could not send code") })
  }
  function verify(id: string) {
    startTransition(async () => {
      const result = await verifyCampaignSender(id, codes[id] ?? "")
      if (result.ok) { setSenders((list) => list.map((sender) => sender.id === id ? { ...sender, verified: true } : sender)); toast.success("Sender verified"); router.refresh() }
      else toast.error(result.message ?? "Invalid code")
    })
  }
  function choose(sender: Sender) {
    startTransition(async () => { if (await onChoose(sender)) setSelected(sender.id) })
  }
  return <div className="space-y-6">
    <div className="space-y-3">{senders.map((sender) => <div key={sender.id} className={`rounded-2xl border p-4 ${selected === sender.id ? "border-brand bg-[#F5F8FF]" : "border-[#DCE3F5] bg-white"}`}><div className="flex flex-wrap items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-[#F1EEE7] text-neutral-700"><MailCheck className="size-4" /></span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-foreground">{sender.name}</p><p className="truncate text-xs text-neutral-500">{sender.email}</p></div><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${sender.verified ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{sender.verified ? "Verified" : "Pending"}</span>{sender.verified && <Button type="button" size="sm" variant={selected === sender.id ? "outline" : "default"} disabled={pending || selected === sender.id} onClick={() => choose(sender)} className="rounded-xl">{selected === sender.id ? <><Check className="mr-1 size-3.5" />Selected</> : chooseLabel}</Button>}</div>{!sender.verified && <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E5EBFA] pt-4"><Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => request(sender.id)} className="rounded-xl">Send verification code</Button><Input aria-label={`Verification code for ${sender.email}`} inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="8-digit code" value={codes[sender.id] ?? ""} onChange={(event) => setCodes((prev) => ({ ...prev, [sender.id]: event.target.value }))} className="h-8 w-36 rounded-xl" /><Button type="button" size="sm" disabled={pending || (codes[sender.id] ?? "").length !== 8} onClick={() => verify(sender.id)} className="rounded-xl bg-brand text-white hover:bg-brand-700">Verify</Button></div>}</div>)}{senders.length === 0 && <div className="rounded-2xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] px-5 py-7 text-center"><ShieldCheck className="mx-auto size-7 text-neutral-500" /><p className="mt-2 text-sm font-semibold text-neutral-800">No sender yet</p><p className="mt-1 text-xs text-neutral-500">Add a sender and verify its mailbox to continue.</p></div>}</div>
    {adding ? <form onSubmit={add} className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-[#F5F8FF] p-5"><h3 className="text-sm font-bold text-foreground">Add sender</h3><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="sender-name">Sender name</Label><Input id="sender-name" value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} placeholder="Your company" className="h-10 bg-white" /></div><div className="space-y-1.5"><Label htmlFor="sender-email">Sender email</Label><Input id="sender-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} placeholder="hello@company.com" className="h-10 bg-white" /></div></div><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setAdding(false)}>Cancel</Button><Button type="submit" disabled={pending} className="bg-brand text-white hover:bg-brand-700">{pending && <Loader2 className="mr-2 size-4 animate-spin" />}Add sender</Button></div></form> : <Button type="button" variant="outline" onClick={() => setAdding(true)} className="rounded-xl border-[#C7D1EE]"><Plus className="mr-2 size-4" />{senders.length ? "Add another sender" : "Add sender"}</Button>}
  </div>
}
