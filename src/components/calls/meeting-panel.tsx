"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { format } from "date-fns"
import { Video, Plus, Check, X, Loader2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { createMeeting, setMeetingStatus } from "@/actions/meetings"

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
}: {
  leadId: string
  meetings: MeetingRow[]
  allowMeeting: boolean
}) {
  const [open, setOpen] = React.useState(false)

  if (!allowMeeting) return null

  return (
    <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-neutral-900">Meetings</h3>
        <Button
          size="sm"
          onClick={() => setOpen(true)}
          className="h-8 rounded-lg bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold"
        >
          <Plus className="size-3.5 mr-1" />
          Schedule
        </Button>
      </div>

      {meetings.length === 0 ? (
        <p className="text-xs text-neutral-500">No meetings scheduled for this lead.</p>
      ) : (
        <div className="space-y-2">
          {meetings.map((m) => (
            <MeetingRowItem key={m.id} meeting={m} />
          ))}
        </div>
      )}

      <ScheduleMeetingDialog leadId={leadId} open={open} onOpenChange={setOpen} />
    </div>
  )
}

function MeetingRowItem({ meeting }: { meeting: MeetingRow }) {
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()

  function updateStatus(status: "COMPLETED" | "CANCELLED") {
    startTransition(async () => {
      const result = await setMeetingStatus(meeting.id, status)
      if (result.ok) router.refresh()
      else toast.error(result.message ?? "Couldn't update meeting")
    })
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] px-3.5 py-2.5">
      <div className="flex items-center gap-2 min-w-0">
        <Video className="size-3.5 shrink-0 text-blue-600" />
        <div className="min-w-0">
          <p className="text-xs font-bold text-neutral-900">{format(meeting.scheduledAt, "MMM d, yyyy · h:mm a")}</p>
          <p className="text-[10px] text-neutral-500">{meeting.status.charAt(0) + meeting.status.slice(1).toLowerCase()}</p>
        </div>
      </div>
      {meeting.status === "SCHEDULED" && (
        <div className="flex shrink-0 items-center gap-1">
          <Button
            size="icon"
            variant="ghost"
            disabled={pending}
            onClick={() => updateStatus("COMPLETED")}
            className="size-7 rounded-lg text-emerald-600 hover:bg-emerald-50"
          >
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={pending}
            onClick={() => updateStatus("CANCELLED")}
            className="size-7 rounded-lg text-neutral-400 hover:bg-red-50 hover:text-red-600"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}
    </div>
  )
}

function ScheduleMeetingDialog({
  leadId,
  open,
  onOpenChange,
}: {
  leadId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [scheduledAt, setScheduledAt] = React.useState("")
  const [link, setLink] = React.useState("")
  const [notes, setNotes] = React.useState("")
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()

  function submit() {
    if (!scheduledAt) {
      toast.error("Choose a date and time")
      return
    }
    startTransition(async () => {
      const result = await createMeeting({ leadId, scheduledAt, link: link.trim() || undefined, notes: notes.trim() || undefined })
      if (result.ok) {
        toast.success("Meeting scheduled")
        onOpenChange(false)
        setScheduledAt("")
        setLink("")
        setNotes("")
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't schedule meeting")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl border-[#E2DFD8] bg-white sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-neutral-900">Schedule a meeting</DialogTitle>
          <DialogDescription className="text-neutral-600">
            Paste a Google Meet/Zoom link you&apos;ve already created — calendar scheduling isn&apos;t wired up yet.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-neutral-700">Date &amp; time</label>
            <Input
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              disabled={pending}
              className="h-9 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-neutral-700">Meeting link (optional)</label>
            <Input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://meet.google.com/..."
              disabled={pending}
              className="h-9 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
            />
          </div>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            disabled={pending}
            className="min-h-14 rounded-lg border-[#D8D5CD] bg-white text-xs text-neutral-900"
          />
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="rounded-xl border-[#D8D5CD] bg-white text-neutral-700 hover:bg-[#F4F1EA] text-xs font-semibold"
          >
            Cancel
          </Button>
          <Button
            onClick={submit}
            disabled={pending}
            className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold"
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : "Schedule meeting"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
