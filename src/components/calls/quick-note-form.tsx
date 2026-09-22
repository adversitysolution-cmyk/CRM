"use client"

import * as React from "react"
import { useActionState } from "react"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { addLeadNote } from "@/actions/calls"
import type { ActionResult } from "@/actions/auth"
import { StickyNote, Loader2 } from "lucide-react"

const initialState: ActionResult = { ok: false }

export function QuickNoteForm({ leadId }: { leadId: string }) {
  const [state, formAction, pending] = useActionState(addLeadNote, initialState)
  const [body, setBody] = React.useState("")
  const formRef = React.useRef<HTMLFormElement>(null)

  React.useEffect(() => {
    if (state.ok) {
      setBody("")
      formRef.current?.reset()
    }
  }, [state])

  return (
    <form ref={formRef} action={formAction} className="flex items-start gap-2">
      <input type="hidden" name="leadId" value={leadId} />
      <Textarea
        name="body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Quick note — no call needed, e.g. 'spoke to their assistant, call back after 3pm'"
        className="min-h-10 rounded-xl border-[#D8D5CD] bg-white text-xs text-neutral-900 resize-none"
      />
      <Button
        type="submit"
        disabled={pending || !body.trim()}
        size="sm"
        className="h-10 shrink-0 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold"
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : <StickyNote className="size-3.5" />}
        Add
      </Button>
    </form>
  )
}
