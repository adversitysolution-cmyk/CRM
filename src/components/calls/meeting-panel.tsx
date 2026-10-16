"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import Link from "next/link"
import { Video, CalendarPlus, Check, X, Loader2, Link2, Mail } from "lucide-react"
import { copyText } from "@/lib/copy-text"
import { formatStamp } from "@/lib/timezone"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { sendMeetingLink, setMeetingStatus } from "@/actions/meetings"

type MeetingRow = {
  id: string
  scheduledAt: Date
  link: string | null
  notes: string | null
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED"
}

export function MeetingPanel({
  leadId,
  meetings,
  allowMeeting,
  meetingTypes = [],
  leadEmail = null,
  timezone = "UTC",
}: {
  leadId: string
  meetings: MeetingRow[]
  allowMeeting: boolean
  /** The workspace's time zone. Every meeting time is shown in it. */
  timezone?: string
  /** The viewer's own published meeting types (owners and admins: every published one). */
  meetingTypes?: { id: string; name: string }[]
  leadEmail?: string | null
}) {
  if (!allowMeeting) return null

  return (
    <div className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-foreground">Meetings</h3>
          <p className="mt-0.5 text-[11px] text-neutral-500">The lead picks a time that suits them. It lands in your calendar.</p>
        </div>
        <ScheduleWithLink leadId={leadId} meetingTypes={meetingTypes} leadEmail={leadEmail} />
      </div>

      {meetings.length === 0 ? (
        <p className="text-xs text-neutral-500">No meetings for this lead yet.</p>
      ) : (
        <div className="space-y-2">
          {meetings.map((m) => (
            <MeetingRowItem key={m.id} meeting={m} timezone={timezone} />
          ))}
        </div>
      )}
    </div>
  )
}

/** Sends this lead a booking link for one of the meeting types. Meetings are for people already in the CRM. */
function ScheduleWithLink({ leadId, meetingTypes, leadEmail }: { leadId: string; meetingTypes: { id: string; name: string }[]; leadEmail: string | null }) {
  const [open, setOpen] = React.useState(false)
  const [typeId, setTypeId] = React.useState(meetingTypes[0]?.id ?? "")
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()
  // What just happened, shown inside the dialog so it cannot be missed (a toast can vanish before it is read).
  const [outcome, setOutcome] = React.useState<{ ok: boolean; text: string } | null>(null)

  function run(email: boolean) {
    setOutcome(null)
    startTransition(async () => {
      try {
        const result = await sendMeetingLink({ leadId, meetingTypeId: typeId, email })
        if (!result.ok) return void setOutcome({ ok: false, text: result.message ?? "Could not create the link" })
        if (email) {
          setOutcome({ ok: true, text: `Email sent to ${leadEmail}. It also appears in this lead's activity.` })
          router.refresh()
        } else if (result.data?.url) {
          const copied = await copyText(result.data.url)
          setOutcome({ ok: true, text: copied ? "Booking link copied. Paste it in WhatsApp or anywhere you like." : `Copy this link: ${result.data.url}` })
        }
      } catch {
        setOutcome({ ok: false, text: "Something went wrong. Reload the page and try again." })
      }
    })
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} className="h-8 rounded-lg bg-brand text-xs font-semibold text-white hover:bg-brand-700">
        <CalendarPlus className="mr-1 size-3.5" />
        Schedule meeting
      </Button>
      <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setOutcome(null) }}>
        <DialogContent className="rounded-2xl border-[#DCE3F5] bg-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground">Schedule a meeting</DialogTitle>
            <DialogDescription className="text-neutral-600">
              {meetingTypes.length
                ? "Send this lead your booking link. They choose a time you are free, and the meeting appears in your calendar and on this lead. No new lead is created."
                : "You have not published a meeting page yet. Set one up once, and you can send it to any lead."}
            </DialogDescription>
          </DialogHeader>
          {meetingTypes.length > 0 ? (
            <>
              {meetingTypes.length > 1 && (
                <div className="space-y-1">
                  <label htmlFor="meeting-type" className="text-[11px] font-semibold text-neutral-700">Meeting type</label>
                  <select id="meeting-type" value={typeId} onChange={(event) => setTypeId(event.target.value)} disabled={pending} className="h-9 w-full rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs text-foreground outline-none focus:border-brand">
                    {meetingTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
                  </select>
                </div>
              )}
              {outcome && (
                <p role="status" className={`rounded-xl border px-3 py-2 text-xs ${outcome.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{outcome.text}</p>
              )}
              <DialogFooter className="gap-2 sm:gap-2">
                <Button type="button" variant="outline" disabled={pending || !typeId} onClick={() => run(false)} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold text-neutral-700 hover:bg-[#ECF1FF]">
                  <Link2 className="mr-1.5 size-3.5" />Copy link
                </Button>
                <Button type="button" disabled={pending || !typeId || !leadEmail} title={leadEmail ? undefined : "This lead has no email on file"} onClick={() => run(true)} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">
                  {pending ? <Loader2 className="size-4 animate-spin" /> : <><Mail className="mr-1.5 size-3.5" />Email link</>}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <ol className="space-y-2 rounded-xl border border-[#DCE3F5] bg-[#F5F8FF] p-4 text-xs text-neutral-700">
              <li><span className="font-bold text-foreground">1.</span> Set the days and hours you are available.</li>
              <li><span className="font-bold text-foreground">2.</span> Create a meeting type (length, video or phone) and publish it.</li>
              <li><span className="font-bold text-foreground">3.</span> Come back here and send the link to the lead.</li>
            </ol>
          )}
          {meetingTypes.length === 0 && (
            <DialogFooter className="gap-2 sm:gap-2">
              <Button asChild variant="outline" className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold text-neutral-700 hover:bg-[#ECF1FF]">
                <Link href="/dashboard/conversations/meetings/availability">Set availability</Link>
              </Button>
              <Button asChild className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">
                <Link href="/dashboard/conversations/meetings/new">Create meeting type</Link>
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

const STATUS_STYLE = {
  SCHEDULED: "border-[#C7D1EE] bg-[#ECF1FF] text-brand-700",
  COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  CANCELLED: "border-neutral-300 bg-neutral-100 text-neutral-600",
} as const

function MeetingRowItem({ meeting, timezone }: { meeting: MeetingRow; timezone: string }) {
  const [pending, startTransition] = React.useTransition()
  const [confirmCancel, setConfirmCancel] = React.useState(false)
  const router = useRouter()

  function updateStatus(status: "COMPLETED" | "CANCELLED") {
    startTransition(async () => {
      const result = await setMeetingStatus(meeting.id, status)
      if (result.ok) {
        toast.success(status === "COMPLETED" ? "Marked as done" : "Meeting cancelled" + (result.data?.emailSent ? " and the lead was emailed" : ""))
        setConfirmCancel(false)
        router.refresh()
      } else toast.error(result.message ?? "Couldn't update the meeting")
    })
  }

  return (
    <div className="rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Video className="size-4 shrink-0 text-brand" />
          <p className="text-xs font-bold text-foreground">{formatStamp(meeting.scheduledAt, timezone)}</p>
        </div>
        <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[meeting.status]}`}>
          {meeting.status.charAt(0) + meeting.status.slice(1).toLowerCase()}
        </span>
      </div>
      {meeting.status === "SCHEDULED" && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => updateStatus("COMPLETED")} title="The meeting took place" className="h-8 rounded-lg border-emerald-200 bg-white text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50">
            {pending ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Check className="mr-1 size-3.5" />}Mark as done
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setConfirmCancel(true)} title="Cancel this meeting and free the time slot" className="h-8 rounded-lg border-[#DCE3F5] bg-white text-[11px] font-semibold text-neutral-600 hover:bg-red-50 hover:text-red-700">
            <X className="mr-1 size-3.5" />Cancel meeting
          </Button>
        </div>
      )}
      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent className="rounded-2xl border-[#DCE3F5] bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this meeting?</AlertDialogTitle>
            <AlertDialogDescription>
              The time is freed in your calendar. If the lead booked it through your link, they get an email saying it was cancelled.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep meeting</AlertDialogCancel>
            <AlertDialogAction disabled={pending} onClick={(event) => { event.preventDefault(); updateStatus("CANCELLED") }} className="bg-red-600 text-white hover:bg-red-700">
              {pending ? <Loader2 className="size-4 animate-spin" /> : "Yes, cancel it"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
