"use client"

import * as React from "react"
import { useActionState } from "react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { reassignLead } from "@/actions/calls"
import type { ActionResult } from "@/actions/auth"

const initialState: ActionResult = { ok: false }

export function ReassignLeadForm({
  leadId,
  currentAssigneeId,
  assignees,
}: {
  leadId: string
  currentAssigneeId: string | null
  assignees: { id: string; name: string; title: string | null }[]
}) {
  const [, formAction] = useActionState(reassignLead, initialState)
  const formRef = React.useRef<HTMLFormElement>(null)
  const [assignee, setAssignee] = React.useState(currentAssigneeId ?? "")

  if (assignees.length === 0) return null

  return (
    <form ref={formRef} action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="leadId" value={leadId} />
      <input type="hidden" name="assignedToId" value={assignee} />
      <Select
        value={assignee}
        onValueChange={(value) => {
          setAssignee(value)
          requestAnimationFrame(() => formRef.current?.requestSubmit())
        }}
      >
        <SelectTrigger className="h-9 w-52 rounded-xl border-[#D8D5CD] bg-white text-xs">
          <SelectValue placeholder="Assign to..." />
        </SelectTrigger>
        <SelectContent>
          {assignees.map((a) => (
            <SelectItem key={a.id} value={a.id}>
              {a.name}
              {a.title ? ` — ${a.title}` : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </form>
  )
}
