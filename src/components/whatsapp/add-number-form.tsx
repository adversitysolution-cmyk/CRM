"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CircleAlert, Loader2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CopyButton } from "@/components/copy-button"
import { connectWhatsAppNumber } from "@/actions/whatsapp-settings"

type Field = "wabaId" | "phoneNumberId" | "token" | "appSecret"

/** The owner pastes what Meta showed them when they registered the number. Nothing is saved until Meta has confirmed it all. */
export function AddNumberForm({ webhookUrl, usedText, canAdd, startOpen = false }: { webhookUrl: string; usedText: string; canAdd: boolean; startOpen?: boolean }) {
  const [open, setOpen] = React.useState(startOpen)
  const [values, setValues] = React.useState<Record<Field, string>>({ wabaId: "", phoneNumberId: "", token: "", appSecret: "" })
  const [problem, setProblem] = React.useState<{ field?: string; message: string } | null>(null)
  const [warnings, setWarnings] = React.useState<string[]>([])
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()
  const set = (field: Field) => (event: React.ChangeEvent<HTMLInputElement>) => setValues((current) => ({ ...current, [field]: event.target.value }))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setProblem(null)
    setWarnings([])
    startTransition(async () => {
      const result = await connectWhatsAppNumber({ wabaId: values.wabaId, phoneNumberId: values.phoneNumberId, token: values.token, appSecret: values.appSecret || undefined })
      if (!result.ok || !result.data) {
        setProblem({ field: "field" in result ? result.field : undefined, message: result.ok ? "Could not connect the number" : (result.message ?? "Could not connect the number") })
        return
      }
      toast.success(`${result.data.account.displayPhone} is connected`)
      setValues({ wabaId: "", phoneNumberId: "", token: "", appSecret: "" })
      setWarnings(result.data.warnings)
      if (result.data.warnings.length === 0) setOpen(false)
      router.refresh()
    })
  }

  const input = (field: Field, label: string, hint: string, extra: { type?: string; placeholder?: string; optional?: boolean } = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`wa-${field}`} className="text-xs font-semibold text-neutral-800">{label}{extra.optional ? <span className="ml-1 font-normal text-neutral-500">(optional)</span> : null}</Label>
      <Input id={`wa-${field}`} value={values[field]} onChange={set(field)} type={extra.type ?? "text"} autoComplete="off" spellCheck={false} placeholder={extra.placeholder} disabled={pending} className={`h-10 rounded-xl border-[#C7D1EE] bg-white font-mono text-xs ${problem?.field === field ? "border-red-400" : ""}`} />
      {problem?.field === field ? <p className="text-[11px] font-medium text-red-600">{problem.message}</p> : <p className="text-[11px] text-neutral-500">{hint}</p>}
    </div>
  )

  if (!canAdd) return <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{usedText} Ask LeadHub to raise the limit to add another number.</p>
  return (
    <div className="space-y-3">
      {warnings.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-bold">Connected, but check this:</p>
          {warnings.map((warning) => <p key={warning} className="flex gap-2"><CircleAlert className="mt-0.5 size-3.5 shrink-0" />{warning}</p>)}
        </div>
      )}
      {!open ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={() => setOpen(true)} className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700"><Plus className="mr-1.5 size-4" />Add a number</Button>
          <span className="text-[11px] text-neutral-500">{usedText}</span>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-[#F8FAFF] p-5">
          <div>
            <h3 className="text-sm font-bold text-foreground">Add a WhatsApp number</h3>
            <p className="mt-1 text-xs text-neutral-600">Use a number you have already registered in Meta&apos;s WhatsApp Manager. Paste what Meta shows you. LeadHub checks it with Meta before saving.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {input("wabaId", "WhatsApp Business Account ID", "WhatsApp Manager, or your app under WhatsApp, API Setup.", { placeholder: "123456789012345" })}
            {input("phoneNumberId", "Phone number ID", "Not the phone number. A long number beside it in the same place.", { placeholder: "109876543210987" })}
          </div>
          {input("token", "Access token", "From Business Settings, Users, System users, Generate token. Tick both WhatsApp permissions and choose a token that never expires. It is stored encrypted and never shown again.", { type: "password", placeholder: "EAAG..." })}
          {input("appSecret", "App secret", "Needed when the number is under your own Meta app (Settings, Basic, App secret). Without it, replies from customers may not arrive.", { type: "password", placeholder: "32 letters and numbers", optional: true })}
          {problem && !problem.field && <p className="text-xs font-medium text-red-600">{problem.message}</p>}
          <div className="space-y-2 rounded-xl bg-white p-3 text-[11px] leading-relaxed text-neutral-600">
            <p className="font-semibold text-neutral-800">One more setting in your Meta app</p>
            <p>In your app under WhatsApp, Configuration, set the webhook callback URL to the address below, with the verify token LeadHub gave you, and subscribe to: messages, message_template_status_update, message_template_quality_update, template_category_update and phone_number_quality_update.</p>
            <div className="flex items-center gap-2"><code className="min-w-0 flex-1 truncate rounded-md bg-[#F1F5FF] px-2 py-1 text-[11px] text-neutral-800">{webhookUrl}</code><CopyButton value={webhookUrl} label="Copy" /></div>
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending || !values.wabaId || !values.phoneNumberId || !values.token} className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : "Check with Meta and connect"}</Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => { setOpen(false); setProblem(null) }} className="h-10 rounded-xl text-xs font-semibold">Cancel</Button>
          </div>
        </form>
      )}
    </div>
  )
}
