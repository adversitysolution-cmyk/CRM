"use client"

import * as React from "react"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { savePipelineAssignees } from "@/actions/ownership-settings"
import { Button } from "@/components/ui/button"

type Person = { userId: string; name: string; role: string; available: boolean }

export function PipelineAssigneesCard({ pipelineId, people, chosen }: { pipelineId: string; people: Person[]; chosen: string[] }) {
  const [selected, setSelected] = React.useState<string[]>(chosen)
  const [pending, startTransition] = React.useTransition()
  const toggle = (id: string) => setSelected((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]))
  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
      <h2 className="text-sm font-bold text-foreground">Who receives new leads</h2>
      <p className="mt-1 text-xs text-neutral-500">
        New leads in this pipeline are shared fairly: whoever has the fewest open leads gets the next one. Pick the people who should take part, or leave everyone unticked to use every telecaller who is taking leads.
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {people.map((person) => (
          <li key={person.userId}>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] px-3 py-2 text-xs">
              <input type="checkbox" checked={selected.includes(person.userId)} onChange={() => toggle(person.userId)} className="size-4 accent-[var(--brand,#1d4ed8)]" />
              <span className="font-semibold text-foreground">{person.name}</span>
              <span className="text-neutral-500">{person.role === "MEMBER" ? "Member" : "Telecaller"}</span>
              {!person.available && <span className="ml-auto rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">Away</span>}
            </label>
          </li>
        ))}
        {people.length === 0 && <li className="text-xs text-neutral-500">Add a telecaller on the My team page first.</li>}
      </ul>
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await savePipelineAssignees(pipelineId, selected)
            if (result.ok) toast.success(selected.length ? "Saved" : "Saved: every available telecaller can receive leads")
            else toast.error(result.message ?? "Could not save")
          })
        }
        className="mt-4 h-9 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700"
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : "Save"}
      </Button>
    </div>
  )
}
