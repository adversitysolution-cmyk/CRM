"use client"

import * as React from "react"
import { toast } from "sonner"
import { format } from "date-fns"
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
import { WhatsAppChat } from "@/components/calls/whatsapp-chat"
import { ShareToolbar } from "@/components/calls/share-toolbar"
import type { ChatPayload } from "@/lib/whatsapp/lead-chat"

export type MessageHistoryItem = {
  id: string
  channel: "WHATSAPP" | "EMAIL"
  status: "SENT" | "QUEUED" | "FAILED"
  subject: string | null
  body: string
  createdAt: Date
  sentBy: { name: string }
}

export function MessageLeadPanel({
  leadId,
  hasPhone,
  hasEmail,
  allowWhatsApp = true,
  allowEmail = true,
  messages = [],
  whatsappChat = null,
}: {
  leadId: string
  hasPhone: boolean
  hasEmail: boolean
  allowWhatsApp?: boolean
  allowEmail?: boolean
  messages?: MessageHistoryItem[]
  /** The live WhatsApp conversation. When missing, WhatsApp falls back to the old draft box. */
  whatsappChat?: ChatPayload | null
}) {
  type Tab = { value: string; label: string; icon: typeof MessageCircle; node: React.ReactNode }
  const tabs: Tab[] = []
  if (allowWhatsApp) {
    tabs.push({
      value: "whatsapp",
      label: "WhatsApp",
      icon: MessageCircle,
      node: whatsappChat ? (
        <WhatsAppChat
          leadId={leadId}
          initial={whatsappChat}
          earlierDrafts={messages.filter((m) => m.channel === "WHATSAPP" && m.status === "QUEUED").map((m) => ({ id: m.id, body: m.body, at: m.createdAt.toISOString() }))}
        />
      ) : (
        <WhatsAppComposer leadId={leadId} hasPhone={hasPhone} history={messages.filter((m) => m.channel === "WHATSAPP")} />
      ),
    })
  }
  if (allowEmail) {
    tabs.push({
      value: "email",
      label: "Email",
      icon: Mail,
      node: <EmailComposer leadId={leadId} hasEmail={hasEmail} history={messages.filter((m) => m.channel === "EMAIL")} />,
    })
  }

  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
      <h3 className="text-base font-bold text-foreground mb-4">Message lead</h3>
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

const STATUS_LABEL: Record<MessageHistoryItem["status"], { text: string; className: string }> = {
  SENT: { text: "Sent", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  QUEUED: { text: "Queued", className: "border-amber-200 bg-amber-50 text-amber-800" },
  FAILED: { text: "Failed", className: "border-red-200 bg-red-50 text-red-700" },
}

/** Every past message on this channel, oldest first — so the newest sits right above the compose box, chat-style. Nobody has to guess what was already said last time this lead was opened. */
function MessageHistoryList({ history }: { history: MessageHistoryItem[] }) {
  if (history.length === 0) {
    return <p className="text-[11px] text-neutral-400">No messages sent on this channel yet.</p>
  }
  const ordered = [...history].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  return (
    <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] p-3">
      {ordered.map((m) => {
        const status = STATUS_LABEL[m.status]
        return (
          <div key={m.id} className="rounded-lg border border-[#E5EBFA] bg-white p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-neutral-800">{m.sentBy.name}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className={`rounded-md border px-1.5 py-0.5 text-[9px] font-medium ${status.className}`}>{status.text}</span>
                <span className="text-[10px] font-mono text-neutral-400">{format(m.createdAt, "MMM d, h:mm a")}</span>
              </div>
            </div>
            {m.subject && <p className="mt-1 text-xs font-semibold text-foreground">{m.subject}</p>}
            <p className="mt-1 text-xs text-neutral-700 whitespace-pre-wrap">{m.body}</p>
          </div>
        )
      })}
    </div>
  )
}

function WhatsAppComposer({ leadId, hasPhone, history }: { leadId: string; hasPhone: boolean; history: MessageHistoryItem[] }) {
  const [body, setBody] = React.useState("")
  const [drafting, startDrafting] = React.useTransition()
  const [sending, startSending] = React.useTransition()

  if (!hasPhone) {
    return <p className="text-xs text-neutral-500">This lead has no phone number on file.</p>
  }

  return (
    <div className="space-y-3">
      <MessageHistoryList history={history} />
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
          className="h-7 rounded-lg border-[#C7D1EE] bg-white text-[11px] font-semibold hover:bg-[#ECF1FF]"
        >
          {drafting ? <Loader2 className="size-3 animate-spin" /> : <Sparkles className="size-3" />}
          AI draft
        </Button>
      </div>
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Write a message or generate an AI draft…"
        className="min-h-24 rounded-xl border-[#C7D1EE] bg-white text-xs text-foreground"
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
        className="h-9 rounded-xl bg-brand text-white hover:bg-brand-700 text-xs font-semibold w-full"
      >
        {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-3.5" />}
        Send WhatsApp
      </Button>
    </div>
  )
}

function EmailComposer({ leadId, hasEmail, history }: { leadId: string; hasEmail: boolean; history: MessageHistoryItem[] }) {
  const [subject, setSubject] = React.useState("")
  const [body, setBody] = React.useState("")
  const [drafting, startDrafting] = React.useTransition()
  const [sending, startSending] = React.useTransition()

  if (!hasEmail) {
    return <p className="text-xs text-neutral-500">This lead has no email on file.</p>
  }

  return (
    <div className="space-y-3">
      <MessageHistoryList history={history} />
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
          className="h-7 rounded-lg border-[#C7D1EE] bg-white text-[11px] font-semibold hover:bg-[#ECF1FF]"
        >
          {drafting ? <Loader2 className="size-3 animate-spin" /> : <Sparkles className="size-3" />}
          AI draft
        </Button>
      </div>
      <Input
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        placeholder="Subject"
        className="h-9 rounded-xl border-[#C7D1EE] bg-white text-xs text-foreground"
      />
      <ShareToolbar leadId={leadId} onInsert={(addition) => setBody((current) => (current.trim() ? `${current.trimEnd()}\n\n${addition}` : addition))} />
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Write an email or generate an AI draft…"
        className="min-h-28 rounded-xl border-[#C7D1EE] bg-white text-xs text-foreground"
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
        className="h-9 rounded-xl bg-brand text-white hover:bg-brand-700 text-xs font-semibold w-full"
      >
        {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-3.5" />}
        Send email
      </Button>
    </div>
  )
}
