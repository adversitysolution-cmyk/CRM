"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { reassignLead } from "@/actions/calls"

export function ReassignLeadForm({
  leadId,
  currentAssigneeId,
  assignees,
}: {
  leadId: string
  currentAssigneeId: string | null
  assignees: { id: string; name: string; title: string | null }[]
}) {
  const router = useRouter()
  const [assignee, setAssignee] = React.useState(currentAssigneeId ?? "")
  const [pending, startTransition] = React.useTransition()
  // Follow the server: when the list refreshes with a new owner, the box shows it.
  React.useEffect(() => {
    setAssignee(currentAssigneeId ?? "")
  }, [currentAssigneeId])

  if (assignees.length === 0) return null

  function change(value: string) {
    const previous = assignee
    setAssignee(value)
    startTransition(async () => {
      const form = new FormData()
      form.set("leadId", leadId)
      form.set("assignedToId", value)
      const result = await reassignLead(null, form)
      if (result.ok) {
        toast.success(`Assigned to ${assignees.find((a) => a.id === value)?.name ?? "team member"}`)
        router.refresh()
      } else {
        setAssignee(previous)
        toast.error(result.message ?? "Could not assign this lead")
      }
    })
  }

  return (
    <Select value={assignee} onValueChange={change} disabled={pending}>
      <SelectTrigger className="h-9 w-52 rounded-xl border-[#C7D1EE] bg-white text-xs">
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
  )
}
