import { PhoneCall, MessageCircle, Mail, Clock, StickyNote, ArrowRightLeft, Video, Wallet, UserCheck, MoonStar, AlertTriangle, CheckCircle2, UserX, MessagesSquare, Eye, PauseCircle, CalendarClock } from "lucide-react"
import { StageBadge } from "@/components/calls/stage-badge"
import { OUTCOME_LABEL } from "@/lib/lead-stage"
import { formatINR } from "@/lib/currency"
import { formatDayShort, formatStamp } from "@/lib/timezone"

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
  hostJoinHref: string | null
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

type EventEntry = {
  kind: "event"
  id: string
  createdAt: Date
  type: string
  summary: string
  by: string | null
}

type WhatsAppEntry = {
  kind: "whatsapp"
  id: string
  createdAt: Date
  inbound: boolean
  text: string
}

type ActivityEntry = CallEntry | MessageEntry | NoteEntry | StageChangeEntry | MeetingEntry | PaymentEntry | EventEntry | WhatsAppEntry

const EVENT_ICON: Record<string, typeof UserCheck> = {
  ASSIGNED: UserCheck,
  REASSIGNED: UserCheck,
  UNOWNED: UserX,
  AFTER_HOURS_REPLY: MoonStar,
  REPLY_OVERDUE: AlertTriangle,
  REPLIED: CheckCircle2,
  LINK_VIEWED: Eye,
  AUTOMATION_HELD: PauseCircle,
  AUTOMATION_RESUMED: CheckCircle2,
  AUTOMATION_STOPPED: PauseCircle,
  CALL_TASK: PhoneCall,
  PLAN_STARTED: CalendarClock,
  PLAN_ADJUSTED: CalendarClock,
  BARRIER_SET: StickyNote,
}
const EVENT_TONE: Record<string, string> = {
  REPLY_OVERDUE: "border-red-100 bg-red-50/60 text-red-600",
  UNOWNED: "border-red-100 bg-red-50/60 text-red-600",
  REPLIED: "border-emerald-100 bg-emerald-50/50 text-emerald-600",
  LINK_VIEWED: "border-sky-100 bg-sky-50/60 text-sky-600",
}

export function ActivityTimeline({
  callLogs,
  messages,
  notes = [],
  stageChanges = [],
  meetings = [],
  payments = [],
  events = [],
  whatsapp = [],
  meetingHostId,
  timezone = "UTC",
}: {
  events?: { id: string; createdAt: Date; type: string; summary: string; actor: { name: string } | null }[]
  /** What the customer wrote on WhatsApp, and messages the system sent by itself. Messages a person typed are already in `messages`. */
  whatsapp?: { id: string; createdAt: Date; direction: "INBOUND" | "OUTBOUND"; kind: string; body: string | null; templateName: string | null }[]
  meetingHostId?: string
  /** The workspace's time zone, so every time on the lead page matches the clock the team works by. */
  timezone?: string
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
    booking?: {
      id: string
      hostId: string
      status: "CONFIRMED" | "CANCELLED" | "COMPLETED"
      locationType: "VIDEO" | "PHONE" | "IN_PERSON" | "EXTERNAL_LINK" | null
    } | null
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
        hostJoinHref:
          m.booking?.status === "CONFIRMED" &&
          m.booking.locationType === "VIDEO" &&
          m.booking.hostId === meetingHostId
            ? `/meet/host/${m.booking.id}`
            : null,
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
    ...events.map((e): EventEntry => ({ kind: "event", id: e.id, createdAt: e.createdAt, type: e.type, summary: e.summary, by: e.actor?.name ?? null })),
    ...whatsapp.map((m): WhatsAppEntry => ({
      kind: "whatsapp",
      id: m.id,
      createdAt: m.createdAt,
      inbound: m.direction === "INBOUND",
      text: m.body?.trim() || (m.templateName ? `Template “${m.templateName}”` : m.kind === "TEXT" ? "(empty message)" : `(${m.kind.toLowerCase()})`),
    })),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())

  if (entries.length === 0) {
    return <p className="text-xs text-neutral-500">No activity yet. Call, message, or email this lead above.</p>
  }

  return (
    <div className="space-y-3">
      {entries.map((entry) => {
        if (entry.kind === "call") {
          return (
            <div key={`call-${entry.id}`} className="rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <PhoneCall className="size-3.5 text-neutral-500" />
                  {OUTCOME_LABEL[entry.outcome] ?? entry.outcome}
                </span>
                <span className="text-[11px] text-neutral-500 font-mono">
                  {formatStamp(entry.createdAt, timezone)}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-500">
                by {entry.by} · moved to <StageBadge stage={entry.stageAfter} />
                {entry.nextFollowUpAt && ` · follow up ${formatDayShort(entry.nextFollowUpAt, timezone)}`}
              </p>
              {entry.notes && <p className="mt-2 text-xs text-neutral-700 leading-relaxed">{entry.notes}</p>}
            </div>
          )
        }

        if (entry.kind === "event") {
          const Icon = EVENT_ICON[entry.type] ?? Clock
          const tone = EVENT_TONE[entry.type] ?? "border-[#E5EBFA] bg-white text-neutral-500"
          return (
            <div key={`event-${entry.id}`} className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 ${tone.split(" ").slice(0, 2).join(" ")}`}>
              <Icon className={`mt-0.5 size-3.5 shrink-0 ${tone.split(" ")[2] ?? "text-neutral-500"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-neutral-800">{entry.summary}</p>
                <p className="mt-0.5 text-[11px] text-neutral-500 font-mono">
                  {formatStamp(entry.createdAt, timezone)}
                  {entry.by ? ` · ${entry.by}` : " · automatic"}
                </p>
              </div>
            </div>
          )
        }

        if (entry.kind === "whatsapp") {
          return (
            <div key={`wa-${entry.id}`} className={`rounded-xl border p-3.5 ${entry.inbound ? "border-emerald-200 bg-emerald-50/60" : "border-[#E5EBFA] bg-white"}`}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  {entry.inbound ? <MessagesSquare className="size-3.5 text-emerald-600" /> : <MessageCircle className="size-3.5 text-emerald-600" />}
                  {entry.inbound ? "Customer wrote on WhatsApp" : "Automatic WhatsApp message"}
                </span>
                <span className="text-[11px] text-neutral-500 font-mono">{formatStamp(entry.createdAt, timezone)}</span>
              </div>
              <p className="mt-2 text-xs text-neutral-700 leading-relaxed whitespace-pre-wrap">{entry.text}</p>
            </div>
          )
        }

        if (entry.kind === "stageChange") {
          return (
            <div key={`stage-${entry.id}`} className="rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <ArrowRightLeft className="size-3.5 text-violet-600" />
                  Stage changed
                </span>
                <span className="text-[11px] text-neutral-500 font-mono">
                  {formatStamp(entry.createdAt, timezone)}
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
            <div key={`meeting-${entry.id}`} className="rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <Video className="size-3.5 text-blue-600" />
                  Meeting {formatStamp(entry.scheduledAt, timezone)}
                </span>
                <span className="text-[11px] text-neutral-500 font-mono">
                  {formatStamp(entry.createdAt, timezone)}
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
              {entry.hostJoinHref && (
                <a href={entry.hostJoinHref} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-semibold text-blue-700 underline underline-offset-2">
                  Join video as host
                </a>
              )}
            </div>
          )
        }

        if (entry.kind === "payment") {
          return (
            <div key={`payment-${entry.id}`} className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <Wallet className="size-3.5 text-emerald-600" />
                  Payment received — {formatINR(entry.amount)}
                </span>
                <span className="text-[11px] text-neutral-500 font-mono">
                  {formatStamp(entry.createdAt, timezone)}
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
                <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <StickyNote className="size-3.5 text-amber-600" />
                  Note
                </span>
                <span className="text-[11px] text-neutral-500 font-mono">
                  {formatStamp(entry.createdAt, timezone)}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-500">by {entry.by}</p>
              <p className="mt-2 text-xs text-neutral-700 leading-relaxed whitespace-pre-wrap">{entry.body}</p>
            </div>
          )
        }

        return (
          <div key={`msg-${entry.id}`} className="rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] p-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                {entry.channel === "WHATSAPP" ? (
                  <MessageCircle className="size-3.5 text-emerald-600" />
                ) : (
                  <Mail className="size-3.5 text-blue-600" />
                )}
                {entry.channel === "WHATSAPP" ? "WhatsApp" : "Email"}
                {entry.subject ? `: ${entry.subject}` : ""}
              </span>
              <span className="text-[11px] text-neutral-500 font-mono">
                {formatStamp(entry.createdAt, timezone)}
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
