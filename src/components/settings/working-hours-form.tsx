"use client"

import * as React from "react"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { saveWorkingSettings } from "@/actions/ownership-settings"
import { DAY_KEYS, DAY_LABEL, DEFAULT_AFTER_HOURS_REPLY, DEFAULT_HOURS, type BusinessHours, type DayKey } from "@/lib/business-hours"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"

type Props = {
  hours: BusinessHours | null
  timezone: string
  afterHoursReplyEnabled: boolean
  afterHoursReplyText: string | null
  autoAssignLeads: boolean
  firstResponseMinutes: number
  reassignOnMiss: boolean
  disabled: boolean
}

function Row({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] px-4 py-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-foreground">{title}</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-neutral-500">{hint}</p>
      </div>
      <div className="shrink-0 pt-0.5">{children}</div>
    </div>
  )
}

export function WorkingHoursForm(props: Props) {
  const [alwaysOpen, setAlwaysOpen] = React.useState(props.hours === null)
  const [hours, setHours] = React.useState<BusinessHours>(props.hours ?? DEFAULT_HOURS)
  const [reply, setReply] = React.useState(props.afterHoursReplyEnabled)
  const [replyText, setReplyText] = React.useState(props.afterHoursReplyText ?? "")
  const [autoAssign, setAutoAssign] = React.useState(props.autoAssignLeads)
  const [minutes, setMinutes] = React.useState(String(props.firstResponseMinutes))
  const [reassign, setReassign] = React.useState(props.reassignOnMiss)
  const [pending, startTransition] = React.useTransition()
  const locked = props.disabled || pending

  const setDay = (key: DayKey, next: BusinessHours[DayKey]) => setHours((current) => ({ ...current, [key]: next }))

  return (
    <div className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
      <Row title="Always open" hint="Turn on if your team answers at any hour. Turn off to set opening times.">
        <Switch checked={alwaysOpen} disabled={locked} onCheckedChange={setAlwaysOpen} />
      </Row>

      {!alwaysOpen && (
        <div className="space-y-2 rounded-xl border border-[#E5EBFA] p-4">
          <p className="text-[11px] text-neutral-500">Times are in your workspace time zone ({props.timezone}).</p>
          {DAY_KEYS.map((key) => {
            const day = hours[key]
            return (
              <div key={key} className="flex flex-wrap items-center gap-3">
                <label className="flex w-36 items-center gap-2 text-xs font-semibold text-neutral-800">
                  <Switch checked={day !== null} disabled={locked} onCheckedChange={(on) => setDay(key, on ? { open: "09:00", close: "19:00" } : null)} />
                  {DAY_LABEL[key]}
                </label>
                {day ? (
                  <div className="flex items-center gap-2">
                    <Input type="time" value={day.open} disabled={locked} onChange={(event) => setDay(key, { ...day, open: event.target.value })} className="h-9 w-36 rounded-lg border-[#C7D1EE] text-xs" />
                    <span className="text-xs text-neutral-500">to</span>
                    <Input type="time" value={day.close} disabled={locked} onChange={(event) => setDay(key, { ...day, close: event.target.value })} className="h-9 w-36 rounded-lg border-[#C7D1EE] text-xs" />
                  </div>
                ) : (
                  <span className="text-xs text-neutral-400">Closed</span>
                )}
              </div>
            )
          })}
        </div>
      )}

      <Row title="Reply while we are closed" hint="When a customer writes on WhatsApp after hours, send one short message saying when you will answer. Never more than once a night per customer.">
        <Switch checked={reply} disabled={locked || alwaysOpen} onCheckedChange={setReply} />
      </Row>
      {reply && !alwaysOpen && (
        <div className="space-y-1.5">
          <textarea
            value={replyText}
            disabled={locked}
            onChange={(event) => setReplyText(event.target.value)}
            rows={3}
            maxLength={600}
            placeholder={DEFAULT_AFTER_HOURS_REPLY}
            className="w-full rounded-xl border border-[#C7D1EE] bg-white px-3 py-2 text-xs text-foreground"
          />
          <p className="text-[11px] text-neutral-500">Use {"{company}"} for your company name and {"{opens}"} for when you open, like “9:00 am tomorrow”. Leave empty to use the standard message.</p>
        </div>
      )}

      <Row title="Give every new lead an owner" hint="New leads are shared fairly between your telecallers: whoever has the fewest open leads gets the next one. Anyone marked Away is skipped.">
        <Switch checked={autoAssign} disabled={locked} onCheckedChange={setAutoAssign} />
      </Row>

      <Row title="Answer customers within" hint="How long the owner has to reply to a customer's message. The clock starts when you open, so an overnight message is due shortly after opening.">
        <div className="flex items-center gap-2">
          <Input type="number" min={1} max={1440} value={minutes} disabled={locked} onChange={(event) => setMinutes(event.target.value)} className="h-9 w-20 rounded-lg border-[#C7D1EE] text-xs" />
          <span className="text-xs text-neutral-500">minutes</span>
        </div>
      </Row>

      <Row title="Hand on late replies" hint="If the owner has not replied in time, move the lead to the next available person. Owners and admins are told either way.">
        <Switch checked={reassign} disabled={locked || !autoAssign} onCheckedChange={setReassign} />
      </Row>

      {!props.disabled && (
        <Button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await saveWorkingSettings({
                alwaysOpen,
                hours,
                afterHoursReplyEnabled: reply,
                afterHoursReplyText: replyText,
                autoAssignLeads: autoAssign,
                firstResponseMinutes: Number(minutes),
                reassignOnMiss: reassign,
              })
              if (result.ok) toast.success("Working hours and reply rules saved")
              else toast.error(result.message ?? "Could not save")
            })
          }
          className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : "Save working hours"}
        </Button>
      )}
    </div>
  )
}
