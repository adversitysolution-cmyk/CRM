"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { adminCheckConnection, adminLinkTestNumber, adminSendTestTemplate, adminSendTestText, adminUnlinkTestNumber, type ConnectionCheck } from "@/actions/whatsapp-admin"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function WhatsAppDiagnostics({ organizations, linked, hasToken }: { organizations: { id: string; name: string }[]; linked: { organizationId: string; organizationName: string } | null; hasToken: boolean }) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [organizationId, setOrganizationId] = React.useState(linked?.organizationId ?? organizations[0]?.id ?? "")
  const [phone, setPhone] = React.useState("")
  const [text, setText] = React.useState("")
  const [check, setCheck] = React.useState<ConnectionCheck | null>(null)
  const [checkError, setCheckError] = React.useState<string | null>(null)

  function run<T>(action: () => Promise<{ ok: boolean; message?: string; data?: T }>, done: (data?: T) => string) {
    startTransition(async () => {
      const result = await action()
      if (!result.ok) return void toast.error(result.message ?? "Something went wrong")
      toast.success(done(result.data))
      router.refresh()
    })
  }

  return (
    <section className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h2 className="text-sm font-bold">1. Check the connection</h2>
        <p className="text-xs text-neutral-600">Asks Meta about the test number using the server&apos;s token.</p>
        <Button disabled={pending || !hasToken} onClick={() => startTransition(async () => { const result = await adminCheckConnection(); if (result.ok && result.data) { setCheck(result.data); setCheckError(null) } else { setCheck(null); setCheckError(result.ok ? "No answer" : (result.message ?? "Could not check")) } })} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : "Check with Meta"}</Button>
        {!hasToken && <p className="text-[11px] text-red-700">WHATSAPP_ACCESS_TOKEN is not set.</p>}
        {check && (
          <dl className="grid grid-cols-2 gap-2 rounded-xl bg-[#F5F8FF] p-3 text-xs">
            <div><dt className="text-neutral-500">Number</dt><dd className="font-semibold">{check.displayPhone}</dd></div>
            <div><dt className="text-neutral-500">Name</dt><dd className="font-semibold">{check.verifiedName}</dd></div>
            <div><dt className="text-neutral-500">Quality</dt><dd className="font-semibold">{check.quality}</dd></div>
            <div><dt className="text-neutral-500">Daily limit</dt><dd className="font-semibold">{check.tier ?? "—"}</dd></div>
          </dl>
        )}
        {checkError && <p className="text-xs text-red-700">{checkError}</p>}

        <h2 className="pt-2 text-sm font-bold">2. Give the test number to a workspace</h2>
        <p className="text-xs text-neutral-600">Messages are stored under the workspace you pick. A number belongs to one workspace at a time.</p>
        {linked && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Linked to <b>{linked.organizationName}</b>.</p>}
        <div className="flex gap-2">
          <select value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} aria-label="Workspace" className="h-10 min-w-0 flex-1 rounded-xl border border-[#C7D1EE] bg-white px-3 text-xs">
            {organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
          </select>
          <Button disabled={pending || !organizationId} onClick={() => run(() => adminLinkTestNumber(organizationId), () => "Test number linked")} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">Link</Button>
          {linked && <Button variant="outline" disabled={pending} onClick={() => run(() => adminUnlinkTestNumber(), () => "Unlinked")} className="rounded-xl text-xs">Unlink</Button>}
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h2 className="text-sm font-bold">3. Send a test message</h2>
        <p className="text-xs text-neutral-600">The test number can only message numbers added as testers in Meta. A template works any time. Free text works only within 24 hours after that person wrote to the test number.</p>
        <div className="space-y-1.5">
          <Label htmlFor="wa-test-phone" className="text-xs font-semibold">Send to (with country code)</Label>
          <Input id="wa-test-phone" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+91XXXXXXXXXX" className="h-10 rounded-xl border-[#C7D1EE]" />
        </div>
        <Button disabled={pending || !linked} onClick={() => run(() => adminSendTestTemplate(phone), (data) => `Template sent${data?.waMessageId ? ` (${data.waMessageId.slice(0, 18)}…)` : ""}`)} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">Send the sample template</Button>
        <div className="space-y-1.5 border-t border-[#EEF2FB] pt-4">
          <Label htmlFor="wa-test-text" className="text-xs font-semibold">Or free text (after they wrote to the test number)</Label>
          <Input id="wa-test-text" value={text} onChange={(event) => setText(event.target.value)} maxLength={1000} placeholder="Hello from LeadHub" className="h-10 rounded-xl border-[#C7D1EE]" />
        </div>
        <Button variant="outline" disabled={pending || !linked || !text.trim()} onClick={() => run(() => adminSendTestText(phone, text), () => "Message sent")} className="rounded-xl text-xs font-semibold">Send text</Button>
        {!linked && <p className="text-[11px] text-neutral-500">Link the test number to a workspace first.</p>}
      </div>
    </section>
  )
}
