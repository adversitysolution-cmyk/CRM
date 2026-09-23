"use client"

import * as React from "react"
import { toast } from "sonner"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  generateWhatsAppDraft,
  generateEmailDraftForLead,
  sendWhatsAppToLead,
  sendEmailToLead,
} from "@/actions/calls"
import { MessageCircle, Mail, Sparkles, Loader2, Send } from "lucide-react"

export function MessageLeadPanel({
  leadId,
  hasPhone,
  hasEmail,
  allowWhatsApp = true,
  allowEmail = true,
}: {
  leadId: string
  hasPhone: boolean
  hasEmail: boolean
  allowWhatsApp?: boolean
  allowEmail?: boolean
}) {
  type Tab = { value: string; label: string; icon: typeof MessageCircle; node: React.ReactNode }
  const tabs: Tab[] = []
  if (allowWhatsApp) {
    tabs.push({ value: "whatsapp", label: "WhatsApp", icon: MessageCircle, node: <WhatsAppComposer leadId={leadId} hasPhone={hasPhone} /> })
  }
  if (allowEmail) {
    tabs.push({ value: "email", label: "Email", icon: Mail, node: <EmailComposer leadId={leadId} hasEmail={hasEmail} /> })
  }

  return (
    <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
      <h3 className="text-base font-bold text-neutral-900 mb-4">Message lead</h3>
      {tabs.length === 0 ? (
        <p className="text-xs text-neutral-500">Messaging isn&apos;t enabled for this lead&apos;s current stage.</p>
      ) : (
        <Tabs defaultValue={tabs[0].value}>
          <TabsList className="mb-4">
            {tabs.map((t) => (
              <TabsTrigger key={t.value} value={t.value} className="text-xs">
                <t.icon className="size-3.5 mr-1" /> {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.map((t) => (
            <TabsContent key={t.value} value={t.value}>
              {t.node}
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  )
}

function WhatsAppComposer({ leadId, hasPhone }: { leadId: string; hasPhone: boolean }) {
  const [body, setBody] = React.useState("")
  const [drafting, startDrafting] = React.useTransition()
  const [sending, startSending] = React.useTransition()

  if (!hasPhone) {
    return <p className="text-xs text-neutral-500">This lead has no phone number on file.</p>
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-neutral-500">Drafted for WhatsApp — casual, under 60 words</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={drafting}
          onClick={() =>
            startDrafting(async () => {
              const result = await generateWhatsAppDraft(leadId)
              if (result.ok) {
                if (result.data) setBody(result.data.body)
              } else {
                toast.error(result.message ?? "Couldn't draft a message")
              }
            })
          }
          className="h-7 rounded-lg border-[#D8D5CD] bg-white text-[11px] font-semibold hover:bg-[#F4F1EB]"
        >
          {drafting ? <Loader2 className="size-3 animate-spin" /> : <Sparkles className="size-3" />}
          AI draft
        </Button>
      </div>
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Write a message or generate an AI draft…"
        className="min-h-24 rounded-xl border-[#D8D5CD] bg-white text-xs text-neutral-900"
      />
      <Button
        type="button"
        disabled={sending || !body.trim()}
        onClick={() =>
          startSending(async () => {
            const fd = new FormData()
            fd.set("leadId", leadId)
            fd.set("body", body)
            const result = await sendWhatsAppToLead(undefined, fd)
            if (!result.ok) {
              toast.error(result.message ?? "Couldn't send message")
              return
            }
            if (result.data?.status === "SENT") {
              toast.success("WhatsApp message sent")
              setBody("")
            } else {
              toast.message("Message logged as queued", {
                description: result.data?.providerMessage ?? "No WhatsApp provider connected yet.",
              })
              setBody("")
            }
          })
        }
        className="h-9 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold w-full"
      >
        {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-3.5" />}
        Send WhatsApp
      </Button>
    </div>
  )
}

function EmailComposer({ leadId, hasEmail }: { leadId: string; hasEmail: boolean }) {
  const [subject, setSubject] = React.useState("")
  const [body, setBody] = React.useState("")
  const [drafting, startDrafting] = React.useTransition()
  const [sending, startSending] = React.useTransition()

  if (!hasEmail) {
    return <p className="text-xs text-neutral-500">This lead has no email on file.</p>
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-neutral-500">Short professional follow-up</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={drafting}
          onClick={() =>
            startDrafting(async () => {
              const result = await generateEmailDraftForLead(leadId)
              if (result.ok) {
                if (result.data) {
                  setSubject(result.data.subject ?? "")
                  setBody(result.data.body)
                }
              } else {
                toast.error(result.message ?? "Couldn't draft an email")
              }
            })
          }
          className="h-7 rounded-lg border-[#D8D5CD] bg-white text-[11px] font-semibold hover:bg-[#F4F1EB]"
        >
          {drafting ? <Loader2 className="size-3 animate-spin" /> : <Sparkles className="size-3" />}
          AI draft
        </Button>
      </div>
      <Input
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        placeholder="Subject"
        className="h-9 rounded-xl border-[#D8D5CD] bg-white text-xs text-neutral-900"
      />
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Write an email or generate an AI draft…"
        className="min-h-28 rounded-xl border-[#D8D5CD] bg-white text-xs text-neutral-900"
      />
      <Button
        type="button"
        disabled={sending || !body.trim() || !subject.trim()}
        onClick={() =>
          startSending(async () => {
            const fd = new FormData()
            fd.set("leadId", leadId)
            fd.set("subject", subject)
            fd.set("body", body)
            const result = await sendEmailToLead(undefined, fd)
            if (!result.ok) {
              toast.error(result.message ?? "Couldn't send email")
              return
            }
            if (result.data?.status === "SENT") {
              toast.success("Email sent")
              setSubject("")
              setBody("")
            } else {
              toast.message("Email logged as queued", {
                description: result.data?.providerMessage ?? "SMTP isn't configured yet.",
              })
              setSubject("")
              setBody("")
            }
          })
        }
        className="h-9 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold w-full"
      >
        {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-3.5" />}
        Send email
      </Button>
    </div>
  )
}
