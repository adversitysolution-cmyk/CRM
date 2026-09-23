import { PhoneCall, MessageCircle, Mail, Clock, StickyNote, ArrowRightLeft, Video, Wallet } from "lucide-react"
import { StageBadge } from "@/components/calls/stage-badge"
import { OUTCOME_LABEL } from "@/lib/lead-stage"
import { format } from "date-fns"

type CallEntry = {
  kind: "call"
  id: string
  createdAt: Date
  outcome: string
  stageAfter: string
  notes: string | null
  nextFollowUpAt: Date | null
  by: string
}

type MessageEntry = {
  kind: "message"
  id: string
  createdAt: Date
  channel: "WHATSAPP" | "EMAIL"
  status: "SENT" | "QUEUED" | "FAILED"
  subject: string | null
  body: string
  by: string
}

type NoteEntry = {
  kind: "note"
  id: string
  createdAt: Date
  body: string
  by: string
}

type StageChangeEntry = {
  kind: "stageChange"
  id: string
  createdAt: Date
  fromStageName: string | null
  toStageName: string
  by: string
}

type MeetingEntry = {
  kind: "meeting"
  id: string
  createdAt: Date
  scheduledAt: Date
  link: string | null
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED"
  by: string
}

type PaymentEntry = {
  kind: "payment"
  id: string
  createdAt: Date
  amount: number
  currency: string
  method: string
  reference: string | null
  by: string
}

type ActivityEntry = CallEntry | MessageEntry | NoteEntry | StageChangeEntry | MeetingEntry | PaymentEntry

export function ActivityTimeline({
  callLogs,
  messages,
  notes = [],
  stageChanges = [],
  meetings = [],
  payments = [],
}: {
  callLogs: {
    id: string
    createdAt: Date
    outcome: string
    stageAfter: string
    notes: string | null
    nextFollowUpAt: Date | null
    calledBy: { name: string }
  }[]
  messages: {
    id: string
    createdAt: Date
    channel: "WHATSAPP" | "EMAIL"
    status: "SENT" | "QUEUED" | "FAILED"
    subject: string | null
    body: string
    sentBy: { name: string }
  }[]
  notes?: {
    id: string
    createdAt: Date
    body: string
    author: { name: string }
  }[]
  stageChanges?: {
    id: string
    createdAt: Date
    fromStageName: string | null
    toStageName: string
    changedBy: { name: string }
  }[]
  meetings?: {
    id: string
    createdAt: Date
    scheduledAt: Date
    link: string | null
    status: "SCHEDULED" | "COMPLETED" | "CANCELLED"
    createdBy: { name: string }
  }[]
  payments?: {
    id: string
    createdAt: Date
    amount: number
    currency: string
    method: string
    reference: string | null
    recordedBy: { name: string }
  }[]
}) {
  const entries: ActivityEntry[] = [
    ...callLogs.map(
      (c): CallEntry => ({
        kind: "call",
        id: c.id,
        createdAt: c.createdAt,
        outcome: c.outcome,
        stageAfter: c.stageAfter,
        notes: c.notes,
        nextFollowUpAt: c.nextFollowUpAt,
        by: c.calledBy.name,
      })
    ),
    ...messages.map(
      (m): MessageEntry => ({
        kind: "message",
        id: m.id,
        createdAt: m.createdAt,
        channel: m.channel,
        status: m.status,
        subject: m.subject,
        body: m.body,
        by: m.sentBy.name,
      })
    ),
    ...notes.map(
      (n): NoteEntry => ({
        kind: "note",
        id: n.id,
        createdAt: n.createdAt,
        body: n.body,
        by: n.author.name,
      })
    ),
    ...stageChanges.map(
      (s): StageChangeEntry => ({
        kind: "stageChange",
        id: s.id,
        createdAt: s.createdAt,
        fromStageName: s.fromStageName,
        toStageName: s.toStageName,
        by: s.changedBy.name,
      })
    ),
    ...meetings.map(
      (m): MeetingEntry => ({
        kind: "meeting",
        id: m.id,
        createdAt: m.createdAt,
        scheduledAt: m.scheduledAt,
        link: m.link,
        status: m.status,
        by: m.createdBy.name,
      })
    ),
    ...payments.map(
      (p): PaymentEntry => ({
        kind: "payment",
        id: p.id,
        createdAt: p.createdAt,
        amount: p.amount,
        currency: p.currency,
        method: p.method,
        reference: p.reference,
        by: p.recordedBy.name,
      })
    ),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())

  if (entries.length === 0) {
    return <p className="text-xs text-neutral-500">No activity yet. Call, message, or email this lead above.</p>
  }

  return (
    <div className="space-y-3">
      {entries.map((entry) => {
        if (entry.kind === "call") {
          return (
            <div key={`call-${entry.id}`} className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                  <PhoneCall className="size-3.5 text-neutral-500" />
                  {OUTCOME_LABEL[entry.outcome] ?? entry.outcome}
                </span>
                <span className="text-[11px] text-neutral-500 font-mono">
                  {format(entry.createdAt, "MMM d, yyyy · h:mm a")}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-500">
                by {entry.by} · moved to <StageBadge stage={entry.stageAfter} />
                {entry.nextFollowUpAt && ` · follow up ${format(entry.nextFollowUpAt, "MMM d")}`}
              </p>
              {entry.notes && <p className="mt-2 text-xs text-neutral-700 leading-relaxed">{entry.notes}</p>}
            </div>
          )
        }

        if (entry.kind === "stageChange") {
          return (
            <div key={`stage-${entry.id}`} className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                  <ArrowRightLeft className="size-3.5 text-violet-600" />
                  Stage changed
                </span>
                <span className="text-[11px] text-neutral-500 font-mono">
                  {format(entry.createdAt, "MMM d, yyyy · h:mm a")}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-500">
                by {entry.by} ·{" "}
                {entry.fromStageName ? `${entry.fromStageName} → ${entry.toStageName}` : entry.toStageName}
              </p>
            </div>
          )
        }

        if (entry.kind === "meeting") {
          return (
            <div key={`meeting-${entry.id}`} className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                  <Video className="size-3.5 text-blue-600" />
                  Meeting {format(entry.scheduledAt, "MMM d, yyyy · h:mm a")}
                </span>
                <span className="text-[11px] text-neutral-500 font-mono">
                  {format(entry.createdAt, "MMM d, yyyy · h:mm a")}
                </span>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-[11px] text-neutral-500">
                by {entry.by}
                {entry.status === "COMPLETED" && (
                  <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                    Completed
                  </span>
                )}
                {entry.status === "CANCELLED" && (
                  <span className="rounded-md border border-neutral-300 bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-600">
                    Cancelled
                  </span>
                )}
                {entry.status === "SCHEDULED" && (
                  <span className="rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                    Scheduled
                  </span>
                )}
              </p>
              {entry.link && (
                <a
                  href={entry.link}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1.5 inline-block text-[11px] text-blue-600 underline underline-offset-2 break-all"
                >
                  {entry.link}
                </a>
              )}
            </div>
          )
        }

        if (entry.kind === "payment") {
          return (
            <div key={`payment-${entry.id}`} className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                  <Wallet className="size-3.5 text-emerald-600" />
                  Payment received —{" "}
                  {entry.amount.toLocaleString(undefined, { style: "currency", currency: entry.currency, maximumFractionDigits: 2 })}
                </span>
                <span className="text-[11px] text-neutral-500 font-mono">
                  {format(entry.createdAt, "MMM d, yyyy · h:mm a")}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-500">
                by {entry.by} · {entry.method.replace(/_/g, " ").toLowerCase()}
                {entry.reference && ` · ref ${entry.reference}`}
              </p>
            </div>
          )
        }

        if (entry.kind === "note") {
          return (
            <div key={`note-${entry.id}`} className="rounded-xl border border-amber-100 bg-amber-50/50 p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                  <StickyNote className="size-3.5 text-amber-600" />
                  Note
                </span>
                <span className="text-[11px] text-neutral-500 font-mono">
                  {format(entry.createdAt, "MMM d, yyyy · h:mm a")}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-500">by {entry.by}</p>
              <p className="mt-2 text-xs text-neutral-700 leading-relaxed whitespace-pre-wrap">{entry.body}</p>
            </div>
          )
        }

        return (
          <div key={`msg-${entry.id}`} className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                {entry.channel === "WHATSAPP" ? (
                  <MessageCircle className="size-3.5 text-emerald-600" />
                ) : (
                  <Mail className="size-3.5 text-blue-600" />
                )}
                {entry.channel === "WHATSAPP" ? "WhatsApp" : "Email"}
                {entry.subject ? `: ${entry.subject}` : ""}
              </span>
              <span className="text-[11px] text-neutral-500 font-mono">
                {format(entry.createdAt, "MMM d, yyyy · h:mm a")}
              </span>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-neutral-500">
              by {entry.by}
              {entry.status === "QUEUED" && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                  <Clock className="size-2.5" /> Queued — provider not connected
                </span>
              )}
              {entry.status === "FAILED" && (
                <span className="rounded-md border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                  Failed to send
                </span>
              )}
              {entry.status === "SENT" && (
                <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                  Sent
                </span>
              )}
            </p>
            <p className="mt-2 text-xs text-neutral-700 leading-relaxed whitespace-pre-wrap">{entry.body}</p>
          </div>
        )
      })}
    </div>
  )
}
