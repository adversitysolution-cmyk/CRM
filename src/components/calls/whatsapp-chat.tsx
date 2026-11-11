"use client"

import * as React from "react"
import { toast } from "sonner"
import { format } from "date-fns"
import { AlertCircle, Check, CheckCheck, Clock, Loader2, Send, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { generateWhatsAppDraft } from "@/actions/calls"
import { getLeadChat, sendLeadWhatsAppFile, sendLeadWhatsAppTemplate, sendLeadWhatsAppText } from "@/actions/whatsapp-chat"
import { ShareToolbar } from "@/components/calls/share-toolbar"
import { renderBody } from "@/lib/whatsapp/templates"
import { tickFor } from "@/lib/whatsapp/eligibility"
import type { ChatPayload, ChatTemplate, ThreadMessage } from "@/lib/whatsapp/lead-chat"

const POLL_MS = 8000

function describe(message: ThreadMessage): string {
  if (message.templateName) return message.body ?? `Template: ${message.templateName}`
  if (message.body) return message.body
  switch (message.kind) {
    case "IMAGE": return "Sent a photo"
    case "VIDEO": return "Sent a video"
    case "AUDIO": return "Sent a voice message"
    case "DOCUMENT": return "Sent a document"
    case "STICKER": return "Sent a sticker"
    case "LOCATION": return "Shared a location"
    case "CONTACTS": return "Shared a contact"
    default: return "Sent a message we can't show yet"
  }
}

function Ticks({ status }: { status: ThreadMessage["status"] }) {
  const { ticks, read, failed } = tickFor(status)
  if (failed) return <AlertCircle className="size-3 text-red-600" aria-label="Failed" />
  if (ticks === 0) return <Clock className="size-3 text-neutral-400" aria-label="Sending" />
  const Icon = ticks === 2 ? CheckCheck : Check
  return <Icon className={`size-3.5 ${read ? "text-sky-500" : "text-neutral-400"}`} aria-label={read ? "Read" : ticks === 2 ? "Delivered" : "Sent"} />
}

/**
 * The WhatsApp conversation with a lead, on the lead's own page. It shows what was said both ways, checks every few seconds for
 * new replies, and only offers the box that is allowed right now: a normal message, an approved template, or nothing and why.
 */
export function WhatsAppChat({ leadId, initial, earlierDrafts }: { leadId: string; initial: ChatPayload; earlierDrafts: { id: string; body: string; at: string }[] }) {
  const [chat, setChat] = React.useState(initial)
  const [text, setText] = React.useState("")
  const [sending, startSending] = React.useTransition()
  const [drafting, startDrafting] = React.useTransition()
  const scroller = React.useRef<HTMLDivElement>(null)
  const lastCount = React.useRef(initial.thread.length)

  const refresh = React.useCallback(async () => {
    const result = await getLeadChat(leadId)
    if (result.ok && result.data) setChat(result.data)
  }, [leadId])

  React.useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === "visible") void refresh() }, POLL_MS)
    return () => clearInterval(timer)
  }, [refresh])

  React.useEffect(() => {
    if (chat.thread.length !== lastCount.current) {
      lastCount.current = chat.thread.length
      scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })
    }
  }, [chat.thread.length])
  React.useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }) }, [])

  function send() {
    startSending(async () => {
      const result = await sendLeadWhatsAppText(leadId, text)
      if (!result.ok) {
        toast.error(result.message ?? "Could not send the message")
      } else {
        setText("")
      }
      await refresh()
    })
  }

  const [showTemplates, setShowTemplates] = React.useState(false)

  const insert = (addition: string) => setText((current) => (current.trim() ? `${current.trimEnd()}\n${addition}` : addition))

  function sendFile(fileId: string, caption: string) {
    startSending(async () => {
      const result = await sendLeadWhatsAppFile(leadId, fileId, caption)
      if (!result.ok) toast.error(result.message ?? "Could not send the file")
      else toast.success("File sent")
      await refresh()
    })
  }

  function sendTemplate(templateId: string, values: Record<string, string>) {
    startSending(async () => {
      const result = await sendLeadWhatsAppTemplate(leadId, templateId, values)
      if (!result.ok) toast.error(result.message ?? "Could not send the template")
      else setShowTemplates(false)
      await refresh()
    })
  }

  const { state } = chat
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-[11px] text-neutral-500">
        <span>{chat.numberLabel ? `From ${chat.numberLabel}` : "No number connected"}</span>
        {state.mode === "text" && state.windowEndsAt && <span>You can reply freely until {format(new Date(state.windowEndsAt), "MMM d, h:mm a")}</span>}
      </div>

      <div ref={scroller} className="max-h-72 min-h-24 space-y-1.5 overflow-y-auto rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] p-3">
        {chat.thread.length === 0 && <p className="py-4 text-center text-[11px] text-neutral-400">No WhatsApp messages with this person yet.</p>}
        {chat.thread.map((message) => {
          const mine = message.direction === "OUT"
          return (
            <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs shadow-2xs ${mine ? "rounded-br-md bg-[#DDE6FF] text-foreground" : "rounded-bl-md border border-[#E5EBFA] bg-white text-foreground"}`}>
                {message.templateName && <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-neutral-500">Template</span>}
                <p className="whitespace-pre-wrap break-words">{describe(message)}</p>
                <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] text-neutral-400">
                  {mine && message.by && <span>{message.by}</span>}
                  <span>{format(new Date(message.at), "MMM d, h:mm a")}</span>
                  {mine && <Ticks status={message.status} />}
                </div>
                {message.status === "FAILED" && message.error && <p className="mt-1 text-[10px] text-red-600">{message.error}</p>}
              </div>
            </div>
          )
        })}
      </div>

      {state.mode === "off" && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{state.reason}</p>}

      {state.mode === "template" && (
        <div className="space-y-2 rounded-xl border border-[#DCE3F5] bg-white p-3">
          <p className="text-xs text-neutral-700">{state.reason}</p>
          <TemplatePicker templates={chat.templates} sending={sending} onSend={sendTemplate} />
          {chat.hiddenTemplates > 0 && <p className="text-[11px] text-neutral-400">{chat.hiddenTemplates} other approved {chat.hiddenTemplates === 1 ? "template is" : "templates are"} not shown because LeadHub cannot send {chat.hiddenTemplates === 1 ? "it" : "them"} yet.</p>}
          <p className="text-[11px] text-neutral-500">Once they reply, you can chat freely again for 24 hours.</p>
        </div>
      )}

      {state.mode === "text" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-neutral-500">Casual and short works best</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={drafting}
              onClick={() => startDrafting(async () => {
                const result = await generateWhatsAppDraft(leadId)
                if (result.ok && result.data) setText(result.data.body)
                else toast.error(result.ok ? "No draft came back" : (result.message ?? "Could not draft a message"))
              })}
              className="h-7 rounded-lg border-[#C7D1EE] bg-white text-[11px] font-semibold hover:bg-[#ECF1FF]"
            >
              {drafting ? <Loader2 className="size-3 animate-spin" /> : <Sparkles className="size-3" />} AI draft
            </Button>
          </div>
          <ShareToolbar leadId={leadId} onInsert={insert} onSendFile={sendFile} sendingFile={sending} />
          <Textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && text.trim() && !sending) send() }}
            placeholder="Write a message…"
            maxLength={4096}
            className="min-h-20 rounded-xl border-[#C7D1EE] bg-white text-xs text-foreground"
          />
          <Button type="button" disabled={sending || !text.trim()} onClick={send} className="h-9 w-full rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">
            {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-3.5" />} Send on WhatsApp
          </Button>
          {chat.templates.length > 0 && (
            <div>
              <button type="button" onClick={() => setShowTemplates((value) => !value)} className="text-[11px] font-semibold text-brand hover:underline">{showTemplates ? "Hide templates" : "Use an approved template instead"}</button>
              {showTemplates && <div className="mt-2 rounded-xl border border-[#DCE3F5] bg-white p-3"><TemplatePicker templates={chat.templates} sending={sending} onSend={sendTemplate} /></div>}
            </div>
          )}
        </div>
      )}

      {earlierDrafts.length > 0 && (
        <details className="rounded-xl border border-[#E5EBFA] bg-white p-3 text-xs">
          <summary className="cursor-pointer font-semibold text-neutral-600">Earlier drafts that were never sent ({earlierDrafts.length})</summary>
          <ul className="mt-2 space-y-1.5">
            {earlierDrafts.map((draft) => (
              <li key={draft.id} className="rounded-lg bg-[#F5F8FF] p-2 text-neutral-600"><span className="text-[10px] text-neutral-400">{format(new Date(draft.at), "MMM d, h:mm a")}</span><p className="whitespace-pre-wrap">{draft.body}</p></li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

/** Pick an approved template, fill its blanks (the ones we know are filled in already), see the message as they will read it, and send. */
function TemplatePicker({ templates, sending, onSend }: { templates: ChatTemplate[]; sending: boolean; onSend: (templateId: string, values: Record<string, string>) => void }) {
  const [id, setId] = React.useState(templates[0]?.id ?? "")
  const [values, setValues] = React.useState<Record<string, Record<number, string>>>({})
  const template = templates.find((item) => item.id === id) ?? templates[0]
  if (!template) return <p className="text-[11px] text-neutral-500">No approved templates you can send yet. An owner or admin can create one under WhatsApp, then Templates.</p>
  const current = Object.fromEntries(template.variables.map((variable) => [variable.index, values[template.id]?.[variable.index] ?? variable.value])) as Record<number, string>
  const preview = renderBody({ body: template.body }, current)
  return (
    <div className="space-y-2">
      <select aria-label="Template" value={template.id} onChange={(event) => setId(event.target.value)} className="h-9 w-full rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs">
        {templates.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.language}{item.category === "MARKETING" ? " · marketing" : ""}</option>)}
      </select>
      {template.variables.map((variable) => (
        <label key={variable.index} className="block text-[11px] font-semibold text-neutral-600">
          {variable.label}
          <input
            value={current[variable.index]}
            onChange={(event) => setValues((all) => ({ ...all, [template.id]: { ...(all[template.id] ?? {}), [variable.index]: event.target.value } }))}
            placeholder={variable.example}
            maxLength={200}
            className="mt-1 h-9 w-full rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs font-normal text-foreground"
          />
        </label>
      ))}
      <div className="rounded-xl bg-[#DDE6FF] p-2.5 text-xs">
        {template.header && <p className="mb-1 font-bold">{template.header}</p>}
        <p className="whitespace-pre-wrap">{preview}</p>
        {template.footer && <p className="mt-1 text-[10px] text-neutral-500">{template.footer}</p>}
      </div>
      {template.needsPermission && <p className="text-[11px] text-amber-800">This is a marketing template. This person has not agreed to marketing messages on WhatsApp yet, so it cannot be sent.</p>}
      <Button type="button" disabled={sending || template.needsPermission} onClick={() => onSend(template.id, Object.fromEntries(Object.entries(current).map(([key, value]) => [key, value])))} className="h-9 w-full rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">
        {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-3.5" />} Send template
      </Button>
    </div>
  )
}
